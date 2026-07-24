use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeRequest<'a> {
    operation: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    source_language: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    target_language: Option<&'a str>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslationCapability {
    pub available: bool,
    pub minimum_system_version: String,
    pub system_version: String,
    #[serde(default)]
    pub message: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct TranslationLanguage {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslationResponse {
    pub text: String,
    pub source_language: String,
    pub target_language: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NativeEnvelope {
    ok: bool,
    #[serde(default)]
    code: Option<String>,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    available: Option<bool>,
    #[serde(default)]
    minimum_system_version: Option<String>,
    #[serde(default)]
    system_version: Option<String>,
    #[serde(default)]
    languages: Option<Vec<TranslationLanguage>>,
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    source_language: Option<String>,
    #[serde(default)]
    target_language: Option<String>,
}

impl NativeEnvelope {
    fn into_error(self) -> String {
        let message = self
            .message
            .unwrap_or_else(|| "Apple 翻译未能完成请求。".to_string());
        match self.code {
            Some(code) => format!("{message}（{code}）"),
            None => message,
        }
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::*;
    use std::ffi::{c_char, c_void, CStr, CString};
    use std::sync::mpsc;
    use std::time::Duration;

    type NativeCallback = extern "C" fn(*const c_char, *mut c_void);

    unsafe extern "C" {
        fn binbot_translation_attach(window: *mut c_void) -> bool;
        fn binbot_translation_call(
            request_json: *const c_char,
            callback: NativeCallback,
            context: *mut c_void,
        ) -> bool;
    }

    extern "C" fn native_callback(response: *const c_char, context: *mut c_void) {
        if context.is_null() {
            return;
        }

        let sender = unsafe { Box::from_raw(context.cast::<mpsc::Sender<String>>()) };
        let response = if response.is_null() {
            r#"{"ok":false,"code":"empty_native_response","message":"原生翻译返回了空结果。"}"#
                .to_string()
        } else {
            unsafe { CStr::from_ptr(response) }
                .to_string_lossy()
                .into_owned()
        };
        let _ = sender.send(response);
    }

    pub fn attach_to_window(window: *mut c_void) -> bool {
        unsafe { binbot_translation_attach(window) }
    }

    pub fn call(request: &NativeRequest<'_>) -> Result<NativeEnvelope, String> {
        let request = serde_json::to_string(request)
            .map_err(|error| format!("无法序列化翻译请求: {error}"))?;
        let request = CString::new(request).map_err(|_| "翻译请求包含无效字符。".to_string())?;
        let (sender, receiver) = mpsc::channel::<String>();
        let context = Box::into_raw(Box::new(sender)).cast::<c_void>();

        let accepted =
            unsafe { binbot_translation_call(request.as_ptr(), native_callback, context) };
        if !accepted {
            unsafe {
                drop(Box::from_raw(context.cast::<mpsc::Sender<String>>()));
            }
            return Err("Apple 翻译桥接未能接收请求。".to_string());
        }

        let response = receiver
            .recv_timeout(Duration::from_secs(180))
            .map_err(|_| "Apple 翻译等待超时，请重试。".to_string())?;
        serde_json::from_str(&response).map_err(|error| format!("无法解析原生翻译结果: {error}"))
    }
}

#[cfg(not(target_os = "macos"))]
mod platform {
    use super::*;

    pub fn call(_request: &NativeRequest<'_>) -> Result<NativeEnvelope, String> {
        Err("Apple 翻译仅支持 macOS。".to_string())
    }
}

#[cfg(target_os = "macos")]
pub fn attach_to_window(window: *mut std::ffi::c_void) -> bool {
    platform::attach_to_window(window)
}

#[tauri::command]
pub async fn translation_capability() -> Result<TranslationCapability, String> {
    #[cfg(not(target_os = "macos"))]
    {
        return Ok(TranslationCapability {
            available: false,
            minimum_system_version: "15.0".to_string(),
            system_version: String::new(),
            message: Some("Apple 翻译仅支持 macOS。".to_string()),
        });
    }

    #[cfg(target_os = "macos")]
    {
        let response = tauri::async_runtime::spawn_blocking(|| {
            platform::call(&NativeRequest {
                operation: "capability",
                text: None,
                source_language: None,
                target_language: None,
            })
        })
        .await
        .map_err(|error| format!("检查翻译能力失败: {error}"))??;

        Ok(TranslationCapability {
            available: response.available.unwrap_or(false),
            minimum_system_version: response
                .minimum_system_version
                .unwrap_or_else(|| "15.0".to_string()),
            system_version: response.system_version.unwrap_or_default(),
            message: response.message,
        })
    }
}

#[tauri::command]
pub async fn translation_languages() -> Result<Vec<TranslationLanguage>, String> {
    let response = tauri::async_runtime::spawn_blocking(|| {
        platform::call(&NativeRequest {
            operation: "languages",
            text: None,
            source_language: None,
            target_language: None,
        })
    })
    .await
    .map_err(|error| format!("读取翻译语言失败: {error}"))??;

    if !response.ok {
        return Err(response.into_error());
    }
    Ok(response.languages.unwrap_or_default())
}

#[tauri::command]
pub async fn translation_translate(
    text: String,
    source_language: Option<String>,
    target_language: String,
) -> Result<TranslationResponse, String> {
    let response = tauri::async_runtime::spawn_blocking(move || {
        platform::call(&NativeRequest {
            operation: "translate",
            text: Some(&text),
            source_language: source_language.as_deref(),
            target_language: Some(&target_language),
        })
    })
    .await
    .map_err(|error| format!("执行翻译失败: {error}"))??;

    if !response.ok {
        return Err(response.into_error());
    }

    Ok(TranslationResponse {
        text: response.text.unwrap_or_default(),
        source_language: response.source_language.unwrap_or_default(),
        target_language: response.target_language.unwrap_or_default(),
    })
}
