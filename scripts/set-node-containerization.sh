#!/usr/bin/env bash
# Set a node's Docker vs no-Docker pool via the admin API.
#
# Usage:
#   JAR=/tmp/nc-admin.txt CSRF=... API=https://api.nairacloud.xyz/v1 \
#     ./scripts/set-node-containerization.sh <nodeId> true|false [notes]
#
# true  = Docker/DinD pool (docker/full plans only)
# false = no-Docker pool (minimal plans only)
set -euo pipefail

NODE_ID="${1:?node id required}"
ALLOW="${2:?true|false required}"
NOTES="${3:-pool change via set-node-containerization.sh}"
API="${API:-https://api.nairacloud.xyz/v1}"
JAR="${JAR:?set JAR to an admin cookie jar}"
CSRF="${CSRF:?set CSRF to nc_csrf value}"

case "$ALLOW" in
  true|false) ;;
  *) echo "second arg must be true or false" >&2; exit 2 ;;
esac

curl -sS -b "$JAR" -H "x-csrf-token: $CSRF" -H "content-type: application/json" \
  -X PATCH "$API/admin/nodes/${NODE_ID}/containerization" \
  -d "{\"allowsContainerization\": ${ALLOW}, \"notes\": $(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$NOTES")}"
echo
