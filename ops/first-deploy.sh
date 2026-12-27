#!/usr/bin/env bash
# First deployment, once: the private GitHub repo, me.env, the release, and the tokens shared with
# wealth, office and rent. Those three must already run a release that has /api/dashboard.
#
#   ops/first-deploy.sh            # reads the AUD tag from a hidden prompt
#   ops/first-deploy.sh --clipboard
#
# The team domain is the same Cloudflare account as travel's, so it is taken from
# ../travel/travel.env; only the new Access application's AUD tag is asked for.
# Nothing secret is printed or lands in shell history. No backup: everything in the database is
# fetched again by itself.
set -euo pipefail
cd "$(dirname "$0")/.."

VPS=../infra/bin/vps
VERSION=${VERSION:-0.1.0}

echo "== GitHub repo"
if git remote get-url origin >/dev/null 2>&1; then
	echo "origin is set, keeping it"
else
	gh repo create mqqx/me --private --source . --remote origin --push \
		--description "Personal dashboard for me.hmmr.dev"
fi

echo "== me.env"
if [[ -f me.env ]] && grep -qE '^CF_ACCESS_AUD=[0-9a-f]{64}$' me.env; then
	echo "me.env is already filled in, keeping it"
else
	team=$(grep -E '^CF_ACCESS_TEAM_DOMAIN=' ../travel/travel.env | tail -1 | cut -d= -f2-)
	[[ $team =~ ^[a-z0-9-]+\.cloudflareaccess\.com$ ]] || {
		echo "no usable CF_ACCESS_TEAM_DOMAIN in ../travel/travel.env" >&2
		exit 1
	}
	if [[ ${1:-} == --clipboard ]]; then
		aud=$(pbpaste | tr -d '[:space:]')
	else
		read -rsp "AUD tag of the me.hmmr.dev Access application: " aud
		echo
	fi
	[[ $aud =~ ^[0-9a-f]{64}$ ]] || { echo "that is not an AUD tag (64 hex characters)" >&2; exit 1; }
	umask 077
	cat > me.env <<-ENV
		CF_ACCESS_TEAM_DOMAIN=$team
		CF_ACCESS_AUD=$aud
		WEALTH_URL=http://wealth:3000
		OFFICE_URL=http://office:3000
		RENT_URL=http://rent:3000
	ENV
	unset aud
	echo "me.env written"
fi

echo "== release $VERSION"
# The only time the local env file goes to the host; later releases leave the host's alone
ops/release.sh "$VERSION" --push-env

echo "== tokens and owner, made and copied on the host"
for app in wealth office rent; do
	"$VPS" env "$app" ME_TOKEN --generate --restart
	"$VPS" env me "$(tr '[:lower:]' '[:upper:]' <<< "$app")_TOKEN" --from "$app:ME_TOKEN"
done
# Whose receivables wealth keeps is also who may open this page
"$VPS" env me OWNER --from wealth:OFFICE_OWNER --restart

echo
echo "Done. Open https://me.hmmr.dev"
