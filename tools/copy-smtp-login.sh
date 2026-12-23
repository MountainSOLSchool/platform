#!/usr/bin/env bash
# Copies the Trigger Email extension's login into the SMTP_LOGIN secret of both
# projects. Prints no secret. See docs/email-sending.md.
set -euo pipefail

PROD=mountain-sol-platform
uri=$(gcloud functions describe ext-firestore-send-email-processqueue \
    --project "$PROD" --region us-east4 \
    --format 'value(serviceConfig.environmentVariables.SMTP_CONNECTION_URI)')
password=$(gcloud secrets versions access latest --project "$PROD" \
    --secret firestore-send-email-SMTP_PASSWORD)

user=${uri#*://}
user=${user%%[@:]*}
if [[ ! $user =~ ^[A-Z0-9]{16,}$ || ! $password =~ ^[A-Za-z0-9+/=]+$ ]]; then
    echo "The extension's login doesn't look like an Amazon SES login." >&2
    exit 1
fi

for project in "$PROD-dev" "$PROD"; do
    printf '{"user":"%s","password":"%s"}' "$user" "$password" |
        gcloud secrets create SMTP_LOGIN --project "$project" \
            --replication-policy automatic --data-file -
done
