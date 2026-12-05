# Java Practice Question Bank (v2)

Plain static site. No build step, no server code, no keys.

## Deploy
Upload everything in this folder to a GitHub repo, then import the repo in Vercel (Framework: Other, leave
build settings empty, click Deploy). Vercel redeploys on every push.

## Compiler
Code is sent from the visitor's browser to the free public Judge0 server (https://ce.judge0.com).
Settings are in `assets/config.js`. If that server is busy or you want more speed/limits, point `judge0Url`
at your own Judge0 server or at Judge0 on RapidAPI (add the key in `headers`).

Optional faster mode: put a JDK 8 `tools.jar` next to `index.html`. The site then compiles inside the
browser (CheerpJ) and uses Judge0 only while that engine loads. Not required.

## Local preview
`node server.js`, open http://localhost:3000/?judge0=%2F  (uses the javac on your machine).

## Editing questions
All data is in `assets/questions.js` (`window.QB`).
