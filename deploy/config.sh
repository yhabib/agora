# Project values for deploy/deploy.sh. The values of one install are in deploy/owner.sh.
ENGINE_ENV=ic
FRONTEND=frontend
ICON_PATH=/favicon.svg

prepare_engine() {
  bash scripts/validate.sh --deploy
}

after_engine_deploy() {
  mops deployed backend
  echo "deploy: commit deployed/backend.most, so mops check tests the next upgrade"
}

deploy_local() {
  icp network status >/dev/null 2>&1 || icp network start -d
  icp deploy -e local
}
