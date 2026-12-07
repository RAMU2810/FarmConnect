# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Backend email OTP configuration

Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`,
`SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in `backend/.env`. Create a Google
App Password after enabling 2-Step Verification; use that App Password for
`SMTP_PASSWORD`, not the Gmail account password. Keep `.env` private and never
commit SMTP credentials. See `backend/.env.example` for the variable names.

The API emails registration and password-reset verification codes. Codes are
stored as hashes, expire after five minutes, and may be resent after a
60-second cooldown. Login uses the verified account's saved role and requires
only the registered email address and password.

## Product image uploads

In development, uploaded listing images are stored under `backend/uploads` when
Cloudinary is not configured. To use Cloudinary, set
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in
`backend/.env`. Cloudinary credentials are required in production because local
disk storage is not suitable for ephemeral or multi-instance deployments.

## Accepted order contact sharing

The customer and farmer can see each other's registered mobile number after
the farmer accepts an order. Contact details are hidden for pending, rejected,
and cancelled orders and are returned only to the two order participants.
Farmers can mark an order Delivered after it has been dispatched; delivery SMS
and delivery OTP configuration are not required.
