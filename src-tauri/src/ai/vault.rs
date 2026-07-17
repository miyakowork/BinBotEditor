use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use aes_gcm::aead::rand_core::RngCore;
use aes_gcm::aead::{Aead, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use serde::{Deserialize, Serialize};
use tempfile::NamedTempFile;
use zeroize::{Zeroize, Zeroizing};

use super::types::{AiError, AiErrorCode};

const VAULT_VERSION: u32 = 1;
const VAULT_AAD: &[u8] = b"BinBotEditor.ai-vault.v1";
const SALT_LENGTH: usize = 16;
const NONCE_LENGTH: usize = 12;
const KEY_LENGTH: usize = 32;
const KDF_MEMORY_KIB: u32 = 19_456;
const KDF_ITERATIONS: u32 = 2;
const KDF_PARALLELISM: u32 = 1;
const MIN_PASSWORD_CHARS: usize = 8;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum VaultStatus {
    Uninitialized,
    Locked,
    Unlocked,
}

#[derive(Deserialize, Serialize)]
struct VaultDocument {
    version: u32,
    salt: Vec<u8>,
    nonce: Vec<u8>,
    ciphertext: Vec<u8>,
}

struct UnlockedVault {
    salt: Vec<u8>,
    key: Zeroizing<[u8; KEY_LENGTH]>,
    secrets: HashMap<String, String>,
}

impl Drop for UnlockedVault {
    fn drop(&mut self) {
        self.salt.zeroize();
        for (mut provider_id, mut secret) in self.secrets.drain() {
            provider_id.zeroize();
            secret.zeroize();
        }
    }
}

pub(crate) struct VaultStore {
    path: PathBuf,
    unlocked: Option<UnlockedVault>,
}

impl VaultStore {
    pub(crate) fn new(path: PathBuf) -> Self {
        Self {
            path,
            unlocked: None,
        }
    }

    pub(crate) fn status(&self) -> VaultStatus {
        if self.unlocked.is_some() {
            VaultStatus::Unlocked
        } else if self.path.exists() {
            VaultStatus::Locked
        } else {
            VaultStatus::Uninitialized
        }
    }

    pub(crate) fn initialize(&mut self, password: &str) -> Result<(), AiError> {
        validate_password(password)?;
        if self.path.exists() {
            return Err(vault_error(
                AiErrorCode::ServiceUnavailable,
                "AI vault already exists",
            ));
        }
        let salt = random_bytes::<SALT_LENGTH>();
        let key = derive_key(password, &salt)?;
        self.unlocked = Some(UnlockedVault {
            salt: salt.to_vec(),
            key,
            secrets: HashMap::new(),
        });
        if let Err(error) = self.persist() {
            self.lock();
            return Err(error);
        }
        Ok(())
    }

    pub(crate) fn unlock(&mut self, password: &str) -> Result<(), AiError> {
        if self.status() == VaultStatus::Uninitialized {
            return Err(vault_error(
                AiErrorCode::VaultNotInitialized,
                "AI vault is not initialized",
            ));
        }
        let document = read_document(&self.path)?;
        if document.version != VAULT_VERSION || document.salt.len() != SALT_LENGTH {
            return Err(unlock_error());
        }
        let key = derive_key(password, &document.salt)?;
        let plaintext = decrypt_document(&document, key.as_ref())?;
        let secrets = serde_json::from_slice::<HashMap<String, String>>(&plaintext)
            .map_err(|_| unlock_error())?;
        self.unlocked = Some(UnlockedVault {
            salt: document.salt,
            key,
            secrets,
        });
        Ok(())
    }

    pub(crate) fn lock(&mut self) {
        self.unlocked = None;
    }

    pub(crate) fn reset(&mut self) -> Result<(), AiError> {
        self.lock();
        match fs::remove_file(&self.path) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(storage_error(error)),
        }
    }

    pub(crate) fn change_password(&mut self, password: &str) -> Result<(), AiError> {
        validate_password(password)?;
        let salt = random_bytes::<SALT_LENGTH>();
        let key = derive_key(password, &salt)?;
        let unlocked = self.unlocked_mut()?;
        let previous_salt = std::mem::replace(&mut unlocked.salt, salt.to_vec());
        let previous_key = std::mem::replace(&mut unlocked.key, key);
        if let Err(error) = self.persist() {
            let unlocked = self.unlocked.as_mut().expect("vault remained unlocked");
            unlocked.salt = previous_salt;
            unlocked.key = previous_key;
            return Err(error);
        }
        Ok(())
    }

    pub(crate) fn set(&mut self, provider_id: &str, api_key: &str) -> Result<(), AiError> {
        if api_key.trim().is_empty() {
            return Err(vault_error(
                AiErrorCode::NotConfigured,
                "AI provider key cannot be blank",
            ));
        }
        let previous = self
            .unlocked_mut()?
            .secrets
            .insert(provider_id.to_owned(), api_key.to_owned());
        if let Err(error) = self.persist() {
            let secrets = &mut self
                .unlocked
                .as_mut()
                .expect("vault remained unlocked")
                .secrets;
            match previous {
                Some(value) => {
                    secrets.insert(provider_id.to_owned(), value);
                }
                None => {
                    secrets.remove(provider_id);
                }
            }
            return Err(error);
        }
        Ok(())
    }

    pub(crate) fn delete(&mut self, provider_id: &str) -> Result<(), AiError> {
        let previous = self.unlocked_mut()?.secrets.remove(provider_id);
        if previous.is_none() {
            return Ok(());
        }
        if let Err(error) = self.persist() {
            self.unlocked
                .as_mut()
                .expect("vault remained unlocked")
                .secrets
                .insert(provider_id.to_owned(), previous.expect("checked above"));
            return Err(error);
        }
        Ok(())
    }

    pub(crate) fn is_configured(&self, provider_id: &str) -> Result<bool, AiError> {
        Ok(self.unlocked_ref()?.secrets.contains_key(provider_id))
    }

    pub(crate) fn get(&self, provider_id: &str) -> Result<String, AiError> {
        self.unlocked_ref()?
            .secrets
            .get(provider_id)
            .cloned()
            .ok_or_else(|| vault_error(AiErrorCode::NotConfigured, "AI provider is not configured"))
    }

    fn unlocked_ref(&self) -> Result<&UnlockedVault, AiError> {
        self.unlocked.as_ref().ok_or_else(|| {
            let code = if self.path.exists() {
                AiErrorCode::VaultLocked
            } else {
                AiErrorCode::VaultNotInitialized
            };
            vault_error(code, "AI vault is locked")
        })
    }

    fn unlocked_mut(&mut self) -> Result<&mut UnlockedVault, AiError> {
        if self.unlocked.is_none() {
            let code = if self.path.exists() {
                AiErrorCode::VaultLocked
            } else {
                AiErrorCode::VaultNotInitialized
            };
            return Err(vault_error(code, "AI vault is locked"));
        }
        Ok(self.unlocked.as_mut().expect("checked above"))
    }

    fn persist(&self) -> Result<(), AiError> {
        let unlocked = self.unlocked_ref()?;
        let plaintext =
            Zeroizing::new(serde_json::to_vec(&unlocked.secrets).map_err(storage_error)?);
        let nonce = random_bytes::<NONCE_LENGTH>();
        let cipher = Aes256Gcm::new_from_slice(unlocked.key.as_ref()).map_err(storage_error)?;
        let ciphertext = cipher
            .encrypt(
                Nonce::from_slice(&nonce),
                aes_gcm::aead::Payload {
                    msg: &plaintext,
                    aad: VAULT_AAD,
                },
            )
            .map_err(storage_error)?;
        let document = VaultDocument {
            version: VAULT_VERSION,
            salt: unlocked.salt.clone(),
            nonce: nonce.to_vec(),
            ciphertext,
        };
        write_document(&self.path, &document)
    }
}

fn validate_password(password: &str) -> Result<(), AiError> {
    if password.chars().count() < MIN_PASSWORD_CHARS {
        Err(vault_error(
            AiErrorCode::VaultUnlockFailed,
            "AI vault password must contain at least 8 characters",
        ))
    } else {
        Ok(())
    }
}

fn random_bytes<const N: usize>() -> [u8; N] {
    let mut bytes = [0_u8; N];
    OsRng.fill_bytes(&mut bytes);
    bytes
}

fn derive_key(password: &str, salt: &[u8]) -> Result<Zeroizing<[u8; KEY_LENGTH]>, AiError> {
    let mut key = Zeroizing::new([0_u8; KEY_LENGTH]);
    let params = Params::new(
        KDF_MEMORY_KIB,
        KDF_ITERATIONS,
        KDF_PARALLELISM,
        Some(KEY_LENGTH),
    )
    .map_err(storage_error)?;
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, key.as_mut())
        .map_err(storage_error)?;
    Ok(key)
}

fn decrypt_document(document: &VaultDocument, key: &[u8]) -> Result<Zeroizing<Vec<u8>>, AiError> {
    if document.nonce.len() != NONCE_LENGTH {
        return Err(unlock_error());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| unlock_error())?;
    cipher
        .decrypt(
            Nonce::from_slice(&document.nonce),
            aes_gcm::aead::Payload {
                msg: &document.ciphertext,
                aad: VAULT_AAD,
            },
        )
        .map(Zeroizing::new)
        .map_err(|_| unlock_error())
}

fn read_document(path: &Path) -> Result<VaultDocument, AiError> {
    let bytes = fs::read(path).map_err(storage_error)?;
    serde_json::from_slice(&bytes).map_err(|_| unlock_error())
}

fn write_document(path: &Path, document: &VaultDocument) -> Result<(), AiError> {
    let parent = path
        .parent()
        .ok_or_else(|| storage_error("missing parent directory"))?;
    fs::create_dir_all(parent).map_err(storage_error)?;
    set_private_directory_permissions(parent)?;
    let mut temporary = NamedTempFile::new_in(parent).map_err(storage_error)?;
    temporary
        .write_all(&serde_json::to_vec(document).map_err(storage_error)?)
        .map_err(storage_error)?;
    temporary.flush().map_err(storage_error)?;
    temporary.as_file().sync_all().map_err(storage_error)?;
    set_private_file_permissions(temporary.path())?;
    temporary.persist(path).map_err(storage_error)?;
    set_private_file_permissions(path)
}

#[cfg(unix)]
fn set_private_directory_permissions(path: &Path) -> Result<(), AiError> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o700)).map_err(storage_error)
}

#[cfg(not(unix))]
fn set_private_directory_permissions(_path: &Path) -> Result<(), AiError> {
    Ok(())
}

#[cfg(unix)]
fn set_private_file_permissions(path: &Path) -> Result<(), AiError> {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(path, fs::Permissions::from_mode(0o600)).map_err(storage_error)
}

#[cfg(not(unix))]
fn set_private_file_permissions(_path: &Path) -> Result<(), AiError> {
    Ok(())
}

fn unlock_error() -> AiError {
    vault_error(
        AiErrorCode::VaultUnlockFailed,
        "AI vault password is incorrect or the vault is damaged",
    )
}

fn storage_error(_error: impl std::fmt::Debug) -> AiError {
    vault_error(
        AiErrorCode::ServiceUnavailable,
        "AI vault storage is unavailable",
    )
}

fn vault_error(code: AiErrorCode, message: impl Into<String>) -> AiError {
    AiError::new(code, message)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::{VaultStatus, VaultStore};

    #[test]
    fn encrypted_vault_round_trip_requires_unlock_after_restart() {
        let directory = tempdir().unwrap();
        let path = directory.path().join("ai-secrets.v1.json");
        let mut vault = VaultStore::new(path.clone());

        assert_eq!(vault.status(), VaultStatus::Uninitialized);
        vault.initialize("correct horse battery staple").unwrap();
        vault.set("deepseek", "sentinel-deepseek-key").unwrap();
        vault.set("qwen", "sentinel-qwen-key").unwrap();
        assert_eq!(vault.status(), VaultStatus::Unlocked);

        let serialized = fs::read_to_string(&path).unwrap();
        assert!(!serialized.contains("sentinel-deepseek-key"));
        assert!(!serialized.contains("sentinel-qwen-key"));

        let mut restarted = VaultStore::new(path);
        assert_eq!(restarted.status(), VaultStatus::Locked);
        assert!(restarted.get("deepseek").is_err());
        restarted.unlock("correct horse battery staple").unwrap();
        assert_eq!(restarted.get("deepseek").unwrap(), "sentinel-deepseek-key");
        assert_eq!(restarted.get("qwen").unwrap(), "sentinel-qwen-key");
    }

    #[test]
    fn wrong_password_and_tampered_ciphertext_never_unlock() {
        let directory = tempdir().unwrap();
        let path = directory.path().join("ai-secrets.v1.json");
        let mut vault = VaultStore::new(path.clone());
        vault.initialize("correct horse battery staple").unwrap();
        vault.set("deepseek", "sentinel-deepseek-key").unwrap();
        vault.lock();

        assert!(vault.unlock("wrong password").is_err());
        assert_eq!(vault.status(), VaultStatus::Locked);

        let mut document: serde_json::Value =
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        document["ciphertext"][0] = serde_json::json!(255);
        fs::write(&path, serde_json::to_vec(&document).unwrap()).unwrap();

        let mut tampered = VaultStore::new(path);
        assert!(tampered.unlock("correct horse battery staple").is_err());
        assert_eq!(tampered.status(), VaultStatus::Locked);
    }

    #[test]
    fn changing_password_reencrypts_all_provider_secrets() {
        let directory = tempdir().unwrap();
        let path = directory.path().join("ai-secrets.v1.json");
        let mut vault = VaultStore::new(path.clone());
        vault.initialize("first secure password").unwrap();
        vault.set("deepseek", "sentinel-deepseek-key").unwrap();
        vault.set("qwen", "sentinel-qwen-key").unwrap();
        vault.change_password("second secure password").unwrap();
        vault.lock();

        assert!(vault.unlock("first secure password").is_err());
        vault.unlock("second secure password").unwrap();
        assert_eq!(vault.get("deepseek").unwrap(), "sentinel-deepseek-key");
        assert_eq!(vault.get("qwen").unwrap(), "sentinel-qwen-key");
    }

    #[test]
    fn reset_removes_an_unrecoverable_vault_and_returns_to_setup() {
        let directory = tempdir().unwrap();
        let path = directory.path().join("ai-secrets.v1.json");
        let mut vault = VaultStore::new(path.clone());
        vault.initialize("correct horse battery staple").unwrap();
        vault.set("deepseek", "sentinel-deepseek-key").unwrap();

        vault.reset().unwrap();

        assert_eq!(vault.status(), VaultStatus::Uninitialized);
        assert!(!path.exists());
        assert!(vault.get("deepseek").is_err());
    }
}
