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

- Every Store Signal role is checked on the server, for every action.
- Text from tickets, photos and voice notes is treated as data, never as instructions to the AI.
- Every value the AI returns is checked again before it is saved.
- Keys and secrets are kept in Forge encrypted variables, never in the code.

The README describes this in more detail, with the results of our prompt injection tests, in [Security and privacy](README.md#security-and-privacy).
