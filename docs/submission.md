# WarmGrid | PrimeStack

## Short write-up

A winter relief coordinator in Gwalior has 120 blankets and requests for 180. How should they divide the shortfall when shelters have different needs? What happens if a volunteer already left?

WarmGrid reserves dispatched loads, serves critical requests first and lets coordinators compare two ways to split a limited supply within each priority. In our simulated round, the two high-priority shelters need 32 and 26 blankets. Splitting 40 equally gives them 20 each. Proportional allocation gives them 22 and 18, covering about 69% of each request. Both plans distribute the same 120 blankets. The difference is who bears the shortage.

Volunteers can take one delivery at a time. The map connects active deliveries to a simulated depot. A donation triggers a new plan while preserving dispatched loads. The activity log records the changes.

We ran the Java 21 Spring Boot planner on Amazon Corretto with the AWS SDK for Java and DynamoDB Local. Each saved plan has a revision. A conditional write keeps two coordinators from overwriting the same revision. React, Leaflet and OpenStreetMap power the interface. All people, requests and shelter locations are fictional. We used OpenAI ChatGPT and Codex for design, implementation, testing and documentation.

## Recording guide

Use the Compose configuration. Show the running app and terminal, with credentials and personal tabs out of view. Use Reset demo only in a disposable round. Record under three minutes.

| Time | Screen and narration |
|---|---|
| 0–15 s | Dashboard. “We are Team PrimeStack. Six shelters need 180 blankets tonight. We have 120. WarmGrid helps us decide what to send and keeps track of what has already left.” |
| 15–45 s | Click By need. Scroll to Allocation changes. “The two critical shelters get 80 first. These two shelters need 32 and 26. Instead of 20 each, they now get 22 and 18. Both get about 69 percent of what they asked for.” |
| 45–80 s | Assign Dev to Hazira House. Point out the dashed line and Directions link. “Dev is taking 22 blankets. This line shows direct distance from our sample depot. The link opens road directions.” |
| 80–105 s | Record a donation of 30 from Campus Club. “The new stock is 150. Watch Hazira stay at 22 while other allocations change. We keep promises already made.” |
| 105–125 s | Mark delivered and show Activity. “The delivery is complete. Dev can take another load. Here is the history of the round.” |
| 125–155 s | Show the DynamoDB Local label, run the commands below and show the conditional write in DynamoStore.java. “We use Amazon Corretto and DynamoDB Local. If two people try to save the same version, only one wins. The other sees the refreshed plan.” |
| 155–165 s | Return to the map. “WarmGrid makes a limited supply easier to share and keeps volunteers from claiming the same load twice.” |

```powershell
docker compose ps
docker compose exec app java -version
```

Upload to YouTube as unlisted or public. Test the video and repository in a signed-out browser. Submit the public repository, video and write-up together. Describe only the features and AWS environment actually demonstrated.
