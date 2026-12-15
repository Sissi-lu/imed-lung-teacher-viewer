"""Shared server-side DeepSeek chat client. No application data or prompts here."""
import json
import os
from http.client import HTTPException, HTTPSConnection
from pathlib import Path


class DeepSeekError(Exception):
    """Safe to log without exposing headers, input or the provider response."""


def _api_key():
    key = os.environ.get('DEEPSEEK_API_KEY', '').strip()
    if not key:
        path = os.environ.get('DEEPSEEK_API_KEY_FILE') or '/data5/zhangzhixuan/Med3DVLM/deepseek/api-key'
        try:
            key = Path(path).expanduser().read_text(encoding='ascii').strip()
        except (OSError, UnicodeError):
            raise DeepSeekError('无法读取 DeepSeek 密钥') from None
    if not key or not key.isascii() or not key.isprintable():
        raise DeepSeekError('DeepSeek 密钥格式无效')
    return key


def chat(messages, *, model=None, thinking=False, max_tokens=1024, timeout=30,
         temperature=0.3, json_output=False):
    """Return assistant text for a list of role/content messages."""
    payload = {
        'model': model or os.getenv('DEEPSEEK_MODEL') or 'deepseek-flash',
        'messages': messages, 'max_tokens': max_tokens, 'stream': False,
        'thinking': {'type': 'enabled' if thinking else 'disabled'},
    }
    if not thinking:
        payload['temperature'] = temperature
    if json_output:
        payload['response_format'] = {'type': 'json_object'}
    body = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode()
    headers = {'Authorization': 'Bearer ' + _api_key(), 'Content-Type': 'application/json'}
    connection = HTTPSConnection('api.deepseek.com', timeout=timeout)
    try:
        connection.request('POST', '/chat/completions', body=body, headers=headers)
        response = connection.getresponse()
        if response.status != 200:
            raise DeepSeekError(f'DeepSeek HTTP {response.status}')
        choice = json.loads(response.read())['choices'][0]
        content = choice['message']['content']
        if choice.get('finish_reason') != 'stop' or not isinstance(content, str) or not content.strip():
            raise DeepSeekError('DeepSeek 未返回完整内容')
        return content.strip()
    except (OSError, HTTPException, ValueError, KeyError, IndexError, TypeError):
        raise DeepSeekError('DeepSeek 网络或响应异常') from None
    finally:
        connection.close()
