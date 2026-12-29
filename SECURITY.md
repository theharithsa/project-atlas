# Security reporting

Report suspected access-control defects, data exposure or credentials privately through [GitHub private vulnerability reporting](https://github.com/theharithsa/project-atlas/security/advisories/new). Include the affected route and a minimal reproduction using fictional values. Keep credentials, private issue content and customer information out of the report.

The hosted dashboard reads open public GitHub boards without a GitHub credential. Shared owners come from the reviewed repository settings. A personal feed accepts one GitHub login and account type per request. Each visitor’s selection is stored in their browser. Repository scope and response fields live in [the API contract](docs/api.md). The authenticated comparison utility writes to a local ignored directory and is separate from the hosted service. The maintained source line is `main`.

The [operator functions](docs/observability.md) can read restricted GitHub metadata. Keep their credentials in Secret Manager. Grant the inspector only to trusted identities and deny client access to worker checkpoints. Verify access to private repository names in Dynatrace and platform request logs. For an exposed token, revoke it at the provider, rotate the dedicated Firebase secret, redeploy affected functions and review recent access.
