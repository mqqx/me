#!/usr/bin/env bash
# First deployment, once: the private GitHub repo, me.env, the release, and the tokens shared with
# wealth, office and rent. Those three must already run a release that has /api/dashboard.
#
#   ops/first-deploy.sh
#
# me.hmmr.dev is one more hostname in the Access application wealth, office and future share, so the
# team domain and AUD tag are taken from ../wealth/wealth.env.
# Nothing secret is printed or lands in shell history. No backup: everything in the database but
# the list of cities is fetched again by itself (docs/decisions.md D4).
set -euo pipefail
cd "$(dirname "$0")/.."

VPS=../infra/bin/vps
VERSION=${VERSION:-0.1.1}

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
	team=$(grep -E '^CF_ACCESS_TEAM_DOMAIN=' ../wealth/wealth.env | tail -1 | cut -d= -f2-)
	aud=$(grep -E '^CF_ACCESS_AUD=' ../wealth/wealth.env | tail -1 | cut -d= -f2-)
	[[ $team =~ ^[a-z0-9-]+\.cloudflareaccess\.com$ && $aud =~ ^[0-9a-f]{64}$ ]] || {
		echo "no usable CF_ACCESS_* in ../wealth/wealth.env" >&2
		exit 1
	}
	# Only for this file: the release would copy the mode into the image, where node can't read it
	install -m 600 /dev/null me.env
	cat > me.env <<-ENV
		CF_ACCESS_TEAM_DOMAIN=$team
		CF_ACCESS_AUD=$aud
		WEALTH_URL=http://wealth:3000
		OFFICE_URL=http://office:3000
		RENT_URL=http://rent:3000
	ENV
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
