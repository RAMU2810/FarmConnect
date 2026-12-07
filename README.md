<<<<<<< HEAD
# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## Language support

FarmConnect supports English, Telugu, Hindi, and Tamil. Translations are maintained in
`localization/locales/`; add new user-facing English strings to each locale file to keep
the catalogs in sync. The selected language is saved in `localStorage` under
`farmconnect-language`.

## Multiple account roles

An account can hold Farmer, Customer, Worker, and Equipment Owner roles. Users can
select multiple roles during registration, add roles later from **Manage My Roles**,
and switch dashboards without signing in again. The active role is stored on the
account and remains effective for backend authorization. Existing single-role
accounts continue to work. A Worker role requires a completed worker profile before
its dashboard and worker-only features are available; Admin remains separate from
public role assignment.

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
=======
# FarmConnect
>>>>>>> 1a78c15b0950044d0c9b3de13f56da0025644dbc
