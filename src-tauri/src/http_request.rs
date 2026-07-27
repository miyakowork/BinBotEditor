use std::time::{Duration, Instant};

use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::{Method, Url};
use serde::{Deserialize, Serialize};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const MAX_REQUEST_BODY_BYTES: usize = 5 * 1024 * 1024;
const MAX_RESPONSE_BODY_BYTES: usize = 5 * 1024 * 1024;
const MAX_HEADERS: usize = 100;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HttpRequestInput {
    pub method: String,
    pub url: String,
    pub headers: Vec<HttpHeader>,
    pub body: Option<String>,
    pub follow_redirects: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HttpHeader {
    pub name: String,
    pub value: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HttpResponseData {
    pub status: u16,
    pub url: String,
    pub duration_ms: u64,
    pub size: usize,
    pub truncated: bool,
    pub content_type: Option<String>,
    pub body_kind: HttpResponseBodyKind,
    pub body: Option<String>,
    pub headers: Vec<HttpHeader>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum HttpResponseBodyKind {
    Text,
    Binary,
}

#[derive(Clone, Debug, Serialize)]
pub(crate) struct HttpRequestError {
    pub code: &'static str,
    pub message: &'static str,
}

impl HttpRequestError {
    const fn new(code: &'static str, message: &'static str) -> Self {
        Self { code, message }
    }
}

fn validate_request(request: &HttpRequestInput) -> Result<(), HttpRequestError> {
    if request.method.trim().is_empty()
        || Method::from_bytes(request.method.trim().as_bytes()).is_err()
    {
        return Err(HttpRequestError::new("invalid_request", "请求方法无效。"));
    }
    let url = Url::parse(request.url.trim())
        .map_err(|_| HttpRequestError::new("invalid_request", "请求 URL 无效。"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(HttpRequestError::new(
            "invalid_request",
            "仅支持 HTTP 和 HTTPS 请求。",
        ));
    }
    if request.headers.len() > MAX_HEADERS {
        return Err(HttpRequestError::new(
            "invalid_request",
            "请求头数量超过限制。",
        ));
    }
    if request
        .body
        .as_ref()
        .is_some_and(|body| body.len() > MAX_REQUEST_BODY_BYTES)
    {
        return Err(HttpRequestError::new(
            "invalid_request",
            "请求体超过 5 MB 限制。",
        ));
    }
    for header in &request.headers {
        if HeaderName::from_bytes(header.name.trim().as_bytes()).is_err()
            || HeaderValue::from_str(&header.value).is_err()
        {
            return Err(HttpRequestError::new("invalid_request", "请求头格式无效。"));
        }
    }
    Ok(())
}

fn request_headers(headers: &[HttpHeader]) -> Result<HeaderMap, HttpRequestError> {
    let mut result = HeaderMap::new();
    for header in headers {
        let name = HeaderName::from_bytes(header.name.trim().as_bytes())
            .map_err(|_| HttpRequestError::new("invalid_request", "请求头格式无效。"))?;
        let value = HeaderValue::from_str(&header.value)
            .map_err(|_| HttpRequestError::new("invalid_request", "请求头格式无效。"))?;
        result.append(name, value);
    }
    Ok(result)
}

fn map_transport_error(error: reqwest::Error) -> HttpRequestError {
    if error.is_timeout() {
        HttpRequestError::new("timeout", "请求超时。")
    } else if error.is_connect() {
        HttpRequestError::new("connection_failed", "无法连接到目标服务。")
    } else {
        HttpRequestError::new("request_failed", "请求未能完成。")
    }
}

#[tauri::command]
pub(crate) async fn http_request_send(
    request: HttpRequestInput,
) -> Result<HttpResponseData, HttpRequestError> {
    validate_request(&request)?;
    let method = Method::from_bytes(request.method.trim().as_bytes())
        .map_err(|_| HttpRequestError::new("invalid_request", "请求方法无效。"))?;
    let redirect = if request.follow_redirects {
        reqwest::redirect::Policy::limited(5)
    } else {
        reqwest::redirect::Policy::none()
    };
    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .redirect(redirect)
        .build()
        .map_err(|_| HttpRequestError::new("request_failed", "请求客户端初始化失败。"))?;
    let started_at = Instant::now();
    let mut response = client
        .request(method, request.url)
        .headers(request_headers(&request.headers)?)
        .body(request.body.unwrap_or_default())
        .send()
        .await
        .map_err(map_transport_error)?;

    let status = response.status().as_u16();
    let url = response.url().to_string();
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned);
    let headers = response
        .headers()
        .iter()
        .map(|(name, value)| HttpHeader {
            name: name.as_str().to_owned(),
            value: value.to_str().unwrap_or("<non-text header>").to_owned(),
        })
        .collect();
    let declared_size = response.content_length();
    let mut body_bytes = Vec::new();
    let mut truncated = declared_size.is_some_and(|size| size > MAX_RESPONSE_BODY_BYTES as u64);
    while let Some(chunk) = response.chunk().await.map_err(map_transport_error)? {
        let remaining = MAX_RESPONSE_BODY_BYTES.saturating_sub(body_bytes.len());
        if remaining == 0 {
            truncated = true;
            break;
        }
        if chunk.len() > remaining {
            body_bytes.extend_from_slice(&chunk[..remaining]);
            truncated = true;
            break;
        }
        body_bytes.extend_from_slice(&chunk);
    }

    let size = declared_size
        .map(|size| usize::try_from(size).unwrap_or(MAX_RESPONSE_BODY_BYTES))
        .unwrap_or(body_bytes.len());
    let (body_kind, body) = match String::from_utf8(body_bytes) {
        Ok(body) => (HttpResponseBodyKind::Text, Some(body)),
        Err(_) => (HttpResponseBodyKind::Binary, None),
    };

    Ok(HttpResponseData {
        status,
        url,
        duration_ms: started_at
            .elapsed()
            .as_millis()
            .try_into()
            .unwrap_or(u64::MAX),
        size,
        truncated,
        content_type,
        body_kind,
        body,
        headers,
    })
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::net::TcpListener;

    use super::{http_request_send, validate_request, HttpHeader, HttpRequestInput};

    fn request(url: &str) -> HttpRequestInput {
        HttpRequestInput {
            method: "GET".into(),
            url: url.into(),
            headers: vec![],
            body: None,
            follow_redirects: true,
        }
    }

    #[test]
    fn accepts_http_and_https_requests() {
        assert!(validate_request(&request("https://example.test/path")).is_ok());
        assert!(validate_request(&request("http://127.0.0.1:8080/health")).is_ok());
    }

    #[test]
    fn rejects_non_http_urls_and_invalid_headers_without_echoing_input() {
        let error = validate_request(&request("file:///private/secret")).unwrap_err();
        assert_eq!(error.code, "invalid_request");
        assert_eq!(error.message, "仅支持 HTTP 和 HTTPS 请求。");

        let mut invalid_header = request("https://example.test");
        invalid_header.headers = vec![HttpHeader {
            name: "bad header".into(),
            value: "value".into(),
        }];
        assert_eq!(
            validate_request(&invalid_header).unwrap_err().message,
            "请求头格式无效。"
        );
    }

    #[test]
    fn sends_a_request_and_returns_a_bounded_text_response_from_a_local_server() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request_bytes = [0_u8; 1024];
            let _ = stream.read(&mut request_bytes).unwrap();
            stream
                .write_all(
                    b"HTTP/1.1 201 Created\r\nContent-Type: application/json\r\nX-Trace: local-test\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}",
                )
                .unwrap();
        });

        let response = tauri::async_runtime::block_on(http_request_send(request(&format!(
            "http://{address}/created"
        ))))
        .unwrap();

        assert_eq!(response.status, 201);
        assert_eq!(response.body.as_deref(), Some("{\"ok\":true}"));
        assert_eq!(response.content_type.as_deref(), Some("application/json"));
        assert!(response
            .headers
            .iter()
            .any(|header| { header.name == "x-trace" && header.value == "local-test" }));
        assert!(!response.truncated);
    }
}
