# Calm Lake Centurian Next preview

The existing Worker publishes the approved CN-02 synthetic build at /next/. Classic stays at /. No Supabase configuration, authentication, staging adapter or migrations are bundled in this route. The preview's content security policy disables network connections. User edits are local to the browser and do not sync with Classic.

The bundled files in centurian/next/ were built from CN-02 commit 5efca662c1182a50d3d1633d0e8daaca1fb91a1e using npm ci and npm test in centurian-next/. The release wrapper in next/index.html adds the sample-data label, link to Classic and preview content security policy. No Worker build-setting change is required. To withdraw the preview, revert this release or use the previous Worker deployment. Neither action affects the live database.
