-- Run read-only against Omniqora in Lovable. No credentials or subject IDs returned.
WITH expected(institution) AS (
  VALUES ('unipathway'), ('skillfinch'), ('aldermere'), ('traindirekt'),
         ('quantminster'), ('stemcoach'), ('aviation'), ('dispatchdeck'),
         ('lessonahead'), ('ilmvero')
)
SELECT e.institution,
       count(s.id) AS spaces,
       count(*) FILTER (WHERE s.enabled) AS enabled_spaces,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM course_studio.delivery d WHERE d.space=s.id AND d.enabled
       )) AS spaces_with_delivery,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM course_studio.members m
         WHERE m.space=s.id AND m.permission::text='reviewer'
           AND NOT EXISTS (SELECT 1 FROM course_studio.members other
             WHERE other.space=s.id AND other.subject=m.subject
               AND other.permission::text IN ('author','connector'))
       )) AS spaces_with_separate_reviewer,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM course_studio.releases r WHERE r.space=s.id
       )) AS spaces_with_releases
FROM expected e LEFT JOIN course_studio.spaces s ON s.institution::text=e.institution
GROUP BY e.institution ORDER BY e.institution;
