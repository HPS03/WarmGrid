# WarmGrid | PrimeStack

## Short write-up

A winter relief coordinator in Gwalior has 120 blankets and requests for 180. How should they divide the shortfall when shelters have different needs? What happens if a volunteer already left?

WarmGrid reserves dispatched loads, serves critical requests first and lets coordinators compare two ways to split a limited supply within each priority. In our simulated round, the two high-priority shelters need 32 and 26 blankets. Splitting 40 equally gives them 20 each. Proportional allocation gives them 22 and 18, covering about 69% of each request. Both plans distribute the same 120 blankets. The difference is who bears the shortage.

Volunteers can take one delivery at a time. The map connects active deliveries to a simulated depot. A donation triggers a new plan while preserving dispatched loads. The activity log records the changes.

We ran the Java 21 Spring Boot planner on Amazon Corretto with the AWS SDK for Java and DynamoDB Local. Each saved plan has a revision. A conditional write keeps two coordinators from overwriting the same revision. React, Leaflet and OpenStreetMap power the interface. All people, requests and shelter locations are fictional. We used OpenAI ChatGPT and Codex for design, implementation, testing, documentation and demo preparation. The demo uses screen captures from the running application, captions and synthetic narration generated with Piper using the [LJ Speech voice](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ljspeech/medium).

## Reproduce the demo

Use a separate test round with DynamoDB Local. Reset demo erases the current round. The sample uses 120 blankets, six shelters and five volunteers. The demo runs locally without provisioning cloud resources.

| Time | What to show |
|---|---|
| 0:00 | Dashboard with Grid view. Critical shelters receive 42 and 38, leaving 40 for high-priority requests. |
| 0:19 | Compare the original allocation of 20 each with By need. The distribution plan now shows 22 for Hazira House and 18 for City Gate. |
| 0:35 | Assign Dev to Hazira House. The line shows direct distance from the simulated depot. Directions opens Google Maps. |
| 0:50 | Record 30 blankets from Campus Club. Total stock rises to 150. Dev keeps the 22 already assigned. |
| 1:06 | Mark the load delivered. Open Activity to review the changes. |
| 1:21 | Select Check storage. Confirm Corretto, DynamoDB Local, 150 total and 22 delivered. |
| 1:32 | Open two dashboard tabs at the same version. In the first, assign Asha to Morar Hall. In the second, try Ravi for Morar Hall. The second update is rejected and the page reloads the current assignment. |

## Verification

A separate automated test submitted two simultaneous claims. One request returned HTTP 200 and the other HTTP 409. The video shows the related stale-tab case. The two cases are distinct. To run the optional integration test, start a disposable DynamoDB Local instance on port 8000, set DYNAMO_TEST=true and run mvn test. The test creates a unique table on that local instance.

## Suggested YouTube description

WarmGrid helps a winter relief coordinator in Gwalior allocate blankets, keep dispatched loads fixed when donations arrive and prevent duplicate assignments. Built by Team PrimeStack for Winter Hacks 2026 with Amazon Corretto 21, DynamoDB Local, Spring Boot and React. All data is simulated. The demo uses synthetic narration.

Source code at https://github.com/HPS03/WarmGrid
