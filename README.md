# WarmGrid

**Team PrimeStack · Winter Hacks 2026**

A coordinator has 120 blankets for six shelters requesting 180. WarmGrid shows which requests can be met, lets volunteers take deliveries and recalculates the remaining plan when conditions change. All names, locations and needs are simulated for a Gwalior demo.

## Demo with DynamoDB Local

Stop the old container first. Run these commands in the repository folder using Docker Desktop.

```powershell
git pull --ff-only
docker compose up --build
```

Open http://127.0.0.1:8080 and look for **DynamoDB Local**. The database is internal to Compose. No AWS keys are required. Press Ctrl+C to stop. Run `docker compose up` to restart. The named volume keeps the demo data. Do not run `docker compose down -v` unless you intend to erase the Compose database.

This uses a separate database. The previous warmgrid-data volume remains untouched. For the original file-backed round, use the standalone Docker commands below.

Try **By need** in a fresh sample round. Hazira and City Gate change from 20 and 20 to 22 and 18. Assign a volunteer to see the line from the simulated depot. The map displays straight-line distances, with a separate Google Maps directions link. It does not track volunteer locations.

[Demo script and submission text](docs/submission.md) · [Optional private AWS deployment](deploy/README.md)

## Run locally with file storage

With Docker Desktop running, open PowerShell at the repository root.

```powershell
docker build -t warmgrid .
docker run --rm -v warmgrid-data:/data -p 127.0.0.1:8080:8080 warmgrid
```

Open http://127.0.0.1:8080. The image serves React and Spring Boot together on Amazon Corretto 21.

### Development without Docker

Install Amazon Corretto JDK 21, Maven 3.9 and Node.js 22 or 24. Run the following in the first terminal at the repository root.

```powershell
java -version
mvn test
mvn spring-boot:run
```

In a second terminal at the same root, run these commands.

```powershell
cd frontend
npm ci
npm run dev
```

Visit http://127.0.0.1:5173. Vite forwards /api requests to port 8080. Run `npm run build` in frontend to check the production bundle.

## Try the scenario

1. Reset the demo. The two critical shelters get 42 and 38 blankets. Hazira House and City Gate each get 20.
2. Assign Hazira House to Dev. Select Thatipur Hall, raise its priority to Critical and recalculate.
3. Hazira keeps its 20. Thatipur gets the remaining 20, leaving City Gate with zero. The previous amounts appear alongside changed rows.
4. Change total stock to 150. Thatipur now receives 22 and City Gate receives 26. Mark Dev's delivery complete.
5. For a race test, open two tabs with the same version and assign the same available load twice. The second tab refreshes after a conflict.

## How it works

- Java 21 and Spring Boot serve GET and POST /api/plan. Commands include the last seen version. Stale updates return HTTP 409. DynamoDB uses consistent reads and conditional writes on the revision. Local files use a synchronized update. Click Refresh to see another operator's changes.
- Reserve committed loads first. Serve critical, high and standard requests in order. Within each tier, Equal split distributes one per shelter per pass. By need uses proportional quotas, rounds down, then awards leftovers to the largest fractional remainders with ties broken by registration order. Lower tiers may receive nothing. This is a transparent heuristic.
- Each shelter gets one dispatch per demo round. Assigned and delivered amounts stay frozen, even for partially filled requests. Stock includes all donations for the round, including dispatched items. Volunteers can accept another load once they mark delivery complete.
- React, Vite, Lucide icons and Leaflet power the UI. Map tiles and data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Tiles require internet. Numbered markers and the list work without them.
- AWS integration uses [Amazon Corretto](https://aws.amazon.com/corretto/) as the Java runtime. For the video, show the actual java -version output and run the planner on that runtime.

## Demo limits

No authentication. The named Docker volume keeps the round after shutdown. Do not share a data file between running instances. Keep this on localhost and use fictional data only. The optional cloud template requires separate setup.

## Credits

Built with assistance from OpenAI ChatGPT / Codex for design, implementation, testing and documentation. Dependencies are listed in pom.xml and frontend/package-lock.json. Their respective licences apply.

## Coordinator workflow

- **Shelters** lets you search the directory or add a request. Use a unique shelter name, latitude, longitude, demand and priority. Try West Hall at 26.23, 78.18.
- **Inventory** records blanket donations and total stock corrections. Total stock cannot fall below the number already assigned or delivered.
- **Volunteers** registers names and starts or ends shifts. Volunteers with active loads must finish delivery first.
- **Distribution plan** compares the allocation before and after the most recent change in supply or demand. Dispatch does not erase this comparison.
- **Activity** includes Check storage, which reads the plan again and displays the active Java runtime, storage type, revision status and blanket totals. It lists up to 200 recent changes in Indian Standard Time. Reset demo clears the round and replaces this history with a reset event.

Standalone Docker saves the plan to /data/plan.json. Reuse the same volume name on every run. For Maven development, set the following in PowerShell before starting Spring Boot to enable local storage.

```powershell
$env:WARMGRID_FILE = "$HOME\warmgrid-demo\plan.json"
```

Without that setting, Maven runs in memory. An existing saved file must be readable. Storage uses an atomic file replacement on a local filesystem. A failed save rolls back the update.
