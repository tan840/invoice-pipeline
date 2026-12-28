# invoice-pipeline
Service-oriented invoice processing pipeline: extraction, EU VAT (VIES) validation, business rules. SDE final project 2026/27

## Run it

You need Node.js 22 or newer and [Ollama](https://ollama.com) running with the extraction model:

```
ollama pull qwen2.5-coder:3b
```

Run `npm install` once in each of `data`, `adapter-vat`, `validation`, `adapter-extraction` and `orchestrator`. Then, from this folder:

```
npm start                 # start all services (Ctrl+C stops them)
node cli invoice.pdf      # in a second terminal: process an invoice
npm test                  # run the tests of all services
```

`npm run demo` starts the services against the VIES test service. With it, `adapter-extraction/samples/invoice-vies-test.pdf` is approved.

The orchestrator only accepts requests with an API key in the `X-API-Key` header. The first start creates a random key in the file `.env`, and the CLI reads it from there. This file is not in Git.

| Service | Port | Task |
|---|---|---|
| data | 3001 | Stores invoices in SQLite |
| adapter-vat | 3002 | Checks VAT numbers through VIES |
| validation | 3003 | Applies the business rules |
| adapter-extraction | 3004 | Reads the fields from a PDF |
| orchestrator | 3005 | Runs an invoice through the other services |
| cli | - | Sends a PDF to the orchestrator and prints the result |

## API documentation

While the services are running, each one shows its documentation at `/docs`, for example http://localhost:3005/docs for the orchestrator. The source is the `openapi.json` file in each service folder.
