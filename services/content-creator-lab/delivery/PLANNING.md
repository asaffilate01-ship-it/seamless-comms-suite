# Private timetable planning

Set planning in the institution service config and seats on each run. Use positive integer seat counts. Use the assigned tutor UUID as the availability key. Only include verified windows from the centre. Each date is a UTC epoch in milliseconds. Resource IDs are unique across the centre. Example synthetic fragment

```json
{
  "planning": {
    "rooms": [{"id":"Studio1","capacity":15,"modes":["classroom"],"verified":true,"from":1800000000000,"until":1800010800000}],
    "availability": {"TUTOR_UUID":[{"verified":true,"from":1800000000000,"until":1800010800000}]}
  }
}
```

Reload the service after changes. The tutor, registrar and director see up to three provisional choices in the academic record, in UTC. Enter the corresponding local time on the tutor form. Saving rechecks every classroom or live slot in the transaction, including repeats. No provider is contacted. An empty planning object blocks synchronous sessions. Omitting planning keeps legacy scheduling with clash checks only. Set it before using verified schedules. Self-study and recorded items are outside this availability check.
