## Packages
framer-motion | Smooth animations for recording pulse and result reveals
lucide-react | Beautiful icons for the UI

## Notes
- Assumes `client/replit_integrations/audio` exists and exports `useVoiceRecorder`.
- Expects `POST /api/process-audio` to accept a base64 encoded audio string and return translations and base64 audio responses.
- Tailwind config should extend fonts for `display` and `sans`.
