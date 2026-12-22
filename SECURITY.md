# Security policy

## Report a problem

Please do not report a security problem in a public issue.

Use **Report a vulnerability** on the **Security** tab of this repository. It sends a private report to the team. Tell us:

- what the problem is and where it is
- how to make it happen, step by step
- what someone could do with it

We will reply within 5 working days and tell you what we plan to do.

## Supported versions

Only the latest version on the `main` branch gets security fixes.

## How the app protects data

- The app takes each person's identity from Forge, never from a name written in chat, and checks their role on the server.
- AI can only answer from a fixed list, and the app checks every value again before it is saved.
- AI cannot accept a transfer, send an alert or choose a candidate. A person does that.
- Keys and secrets are kept in Forge encrypted variables, never in the code.

The README describes this in more detail, with the results of our prompt injection tests, in [Security](README.md#security-ai-can-be-fooled-the-app-cannot).
