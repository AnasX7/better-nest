#!/usr/bin/env bash
# Run after building the CLI. "package" is credential-free; "live" requires Codex login.
set -euo pipefail
exec </dev/null
mode=${1:?expected package or live}
case "$mode" in package|live) ;; *) exit 2 ;; esac
repo=$(git rev-parse --show-toplevel)
trial=$(mktemp -d "${TMPDIR:-/tmp}/better-nest-ci.XXXXXXXX")
trap 'rm -rf "$trial"' EXIT
export BN_TEST_FIXTURE="$repo/.github/fixtures/preview-plain"
(cd "$repo/packages/cli" && npm pack --pack-destination "$trial" --silent)
npm install --global --prefix "$trial/installed cli" "$trial"/create-better-nest-*.tgz
export PATH="$trial/installed cli/bin:$PATH"
mkdir -p "$trial/agent-bin" "$trial/projects with spaces"
cd "$trial/projects with spaces"

if [[ $mode == live ]]; then
  bn preview sessions --yes --no-git --agent codex --auth better-auth
fi

# Stop the child the CLI actually launched. The install checkpoint performs
# a real dependency install first. Neither checkpoint needs model credentials.
cat > "$trial/agent-bin/codex" <<'DRIVER'
#!/usr/bin/env bash
set -euo pipefail
case "$BN_TEST_PHASE" in
  scaffold) test ! -d node_modules ;;
  install) npm install --engine-strict --strict-peer-deps; test -f package-lock.json; test -d node_modules ;;
  fixture) cp -R "$BN_TEST_FIXTURE/." .; exit 0 ;;
  *) exit 2 ;;
esac
cp "$BN_TEST_FIXTURE/.env.example" .env
echo '# local developer override to preserve' >> .env
echo 'export const localEdit = true' > src/local-edit.ts
echo "$BN_TEST_PHASE" > "$BN_TEST_CHECKPOINT"
kill -TERM "$$"
DRIVER
chmod +x "$trial/agent-bin/codex"

for phase in scaffold install; do
  mkdir "$phase"
  pushd "$phase" >/dev/null
  export BN_TEST_CHECKPOINT="$PWD/checkpoint"
  if BN_TEST_PHASE="$phase" PATH="$trial/agent-bin:$PATH" bn preview plain --yes --no-git --agent codex --auth none; then
    echo "Interrupted preview unexpectedly succeeded" >&2
    exit 1
  fi
  test "$(cat checkpoint)" = "$phase"
  cp .better-nest-plain/better-nest.json confirmed.json
  cp .better-nest-plain/BUILD.md confirmed.md
  cp plain/.env expected.env
  if [[ $mode == live ]]; then
    bn resume plain
  else
    # Replay a known-good generated app to exercise the positive verifier
    # from the tarball without giving pull-request code an API credential.
    BN_TEST_PHASE=fixture PATH="$trial/agent-bin:$PATH" bn resume plain
  fi
  cmp confirmed.json .better-nest-plain/better-nest.json
  cmp confirmed.json plain/better-nest.json
  cmp confirmed.md .better-nest-plain/BUILD.md
  cmp expected.env plain/.env
  test "$(cat plain/src/local-edit.ts)" = 'export const localEdit = true'
  echo "PASS: $mode recovery after $phase, with saved choices, local settings, and source edit preserved"
  popd >/dev/null
done
