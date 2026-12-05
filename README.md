# Jiyuung AI

A calm, responsive AI chat app with a GPT-style conversation interface. It runs as a static site: no build step or server required.

## Run it

Open `index.html` in a browser, or serve this folder with any static web server. For example:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Connect an AI model

1. Select **Choose a model** (or the settings gear).
2. Enter an OpenAI-compatible API base URL, API key, and model name.
3. Save, then start a conversation.

The default URL is `https://api.openai.com/v1` and the default model is `gpt-4o-mini`. The provider must allow requests from your browser (CORS). Provider availability, model access, and API charges depend on your account and provider.

**Security note:** This is a browser-only app. The API key is held in `sessionStorage` for the current browser session and sent directly from your browser to the configured provider. It is not sent to Jiyuung or stored in chat history. Do not use a personal API key on a shared device or deploy this as a multi-user app. For production or shared use, move API calls to a backend and keep credentials server-side.

Chat history is stored locally in the browser (`localStorage`). Use the history menu to clear it.
