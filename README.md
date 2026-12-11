# ClassPoint

ClassPoint lets you publish a website from an existing HTML file. Choose your
`.html` or `.htm` file, publish it, and share the generated public link.

## Run locally

Requires Node.js 18 or newer. No dependencies are required.

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000). Published pages are stored
in `data/sites/`. Set `PORT` to change the listening port or `UPLOAD_DIR` to
choose a different storage directory.

To make a published page publicly reachable, deploy this app to a public
Node.js host with persistent storage and expose its port. The generated links
use the address serving the app.

Uploaded pages are public and can contain active HTML and JavaScript. Only
publish files you trust. Published pages are sandboxed by the browser's
Content Security Policy to separate them from the uploader.
