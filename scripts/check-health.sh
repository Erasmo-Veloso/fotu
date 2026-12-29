#!/bin/sh
set -eu
: "${HEALTH_URL:?Set HEALTH_URL to an approved health endpoint}"
response=$(curl --fail --silent --show-error --max-time 5 "$HEALTH_URL")
printf '%s' "$response" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let x;try{x=JSON.parse(s)}catch{process.exit(2)};if(x.status!=="ok"||x.scope!=="liveness")process.exit(1);console.log(JSON.stringify({check:"web_liveness_only",status:"ok"}))})'
