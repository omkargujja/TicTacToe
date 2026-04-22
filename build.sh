#!/usr/bin/env bash
# Native Render (and CI): Node/npm + pip are available on Render build images.
# https://render.com/docs/native-runtimes
set -e
pip install -r requirements.txt
cd frontend
npm install
npm run build
