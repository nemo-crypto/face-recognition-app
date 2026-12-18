#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
ruby project.rb "$work"
xcodebuild -project "$work/LabSmoke.xcodeproj" -scheme LabSmoke -destination "platform=iOS Simulator,id=${1:?simulator UDID}" -parallel-testing-enabled NO test "${@:2}"
