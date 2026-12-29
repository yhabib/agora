# The values of your install, for `bash deploy/deploy.sh engine`.
# Copy this file to deploy/owner.sh and fill it in. Git ignores deploy/owner.sh, so a new clone
# does not have it: keep a copy in a safe place. It holds no secret.
#
# You need this only if you deploy from the source again and again. To install Agora, or to
# upgrade it with a release, see README.md.

# The subnet of your engine, the icp identity that controls the canisters, and its principal.
SUBNET=
IDENTITY=
PRINCIPAL=

# The two canisters of your install. The script never creates a canister.
BACKEND_ID=
FRONTEND_ID=

# Optional. The address of the admin UI, with no slash at the end. If you set it, `/` shows the
# full landing page to a visitor, and the pages name this address.
# SITE_URL="https://$FRONTEND_ID.icp.net"

# Optional. Set it to true to publish /.well-known/ic-architecture, so an assistant can find the
# canisters through ICP MCP. With it, you accept the ICP MCP App Operator Terms. The landing page
# says that ICP MCP works here, so if you set SITE_URL, set this too.
# https://internetcomputer.org/icp-mcp/app-operator-terms/
# ICP_MCP=true

# Optional. Count the visits of the web page with Cloud Engine Analytics. Set the three values, or
# none: the address of the script, the name of the site in the analytics, and the address of the
# canister that gets the events. The page then loads this script, and its policy permits it.
# ANALYTICS_SRC="https://<script-canister-id>.icp.net/tracker.auto.js"
# ANALYTICS_SITE="<site-name>"
# ANALYTICS_CANISTER="https://<events-canister-id>.icp.net"
