$base = "http://localhost:5000/api/v1"
$pass = "Passw0rd123"
$tag = Get-Random -Minimum 1000 -Maximum 9999
$script:last = $null

function Call($method, $path, $token, $body) {
    $headers = @{}
    if ($token) { $headers["Authorization"] = "Bearer $token" }
    $args2 = @{ Method = $method; Uri = "$base$path"; Headers = $headers; UseBasicParsing = $true }
    if ($body) {
        $args2["Body"] = ($body | ConvertTo-Json)
        $args2["ContentType"] = "application/json"
    }
    try {
        $r = Invoke-WebRequest @args2
        $code = [int]$r.StatusCode
        $text = $r.Content
    } catch {
        $code = [int]$_.Exception.Response.StatusCode
        $text = $_.ErrorDetails.Message
    }
    $script:last = $null
    try { $script:last = $text | ConvertFrom-Json } catch { }
    return @{ Code = $code; Text = $text }
}

function Show($label, $expected, $method, $path, $token, $body) {
    $r = Call $method $path $token $body
    $mark = if ($r.Code -eq $expected) { "OK  " } else { "FAIL" }
    $short = $r.Text
    if ($short.Length -gt 110) { $short = $short.Substring(0, 110) + "..." }
    Write-Host ("[{0}] {1}" -f $mark, $label) -ForegroundColor $(if ($mark -eq "OK  ") { "Green" } else { "Red" })
    Write-Host ("       {0} {1}  expected {2}, got {3}" -f $method, $path, $expected, $r.Code)
    Write-Host ("       {0}" -f $short)
}

function Login($email) {
    $r = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType "application/json" -Body (@{ email = $email; password = $pass } | ConvertTo-Json)
    return $r.accessToken
}

Write-Host ""
Write-Host "SETUP: creating two students and one pending tutor" -ForegroundColor Cyan
$euanEmail = "euan$tag@my.xu.edu.ph"
$simonEmail = "simon$tag@my.xu.edu.ph"
$joaquinEmail = "joaquin$tag@my.xu.edu.ph"
Show "Register Euan (student)" 201 "POST" "/auth/register" $null @{ name = "Euan Mercado"; email = $euanEmail; password = $pass; yearLevel = 3 }
$euanId = $script:last.id
Show "Register Simon (student)" 201 "POST" "/auth/register" $null @{ name = "Simon Nolasco"; email = $simonEmail; password = $pass; yearLevel = 2 }
Show "Register Joaquin (tutor, waits for approval)" 201 "POST" "/auth/register" $null @{ name = "Joaquin Bonita"; email = $joaquinEmail; password = $pass; role = "tutor"; specialties = "Automata, Networking" }
$euan = Login $euanEmail
$simon = Login $simonEmail
$joaquin = Login $joaquinEmail
Read-Host "Press Enter to start CHECK 1"

Write-Host ""
Write-Host "CHECK 1  API1 Broken Object Level Authorization" -ForegroundColor Cyan
$req = @{ subject = "Automata"; topic = "DFA minimization"; preferredSchedule = "Dec 14, 3:00 PM"; mode = "online"; panel = "peer" }
Show "Euan posts a request" 201 "POST" "/requests" $euan $req
$id = $script:last.id
Show "Euan views his own request" 200 "GET" "/requests/$id" $euan $null
$req["topic"] = "DFA minimization and NFA"
Show "Euan edits his own request" 200 "PUT" "/requests/$id" $euan $req
Show "Simon views Euan's request" 403 "GET" "/requests/$id" $simon $null
Show "Simon edits Euan's request" 403 "PUT" "/requests/$id" $simon $req
Show "Simon deletes Euan's request" 403 "DELETE" "/requests/$id" $simon $null
Show "Simon lists requests (sees none of Euan's)" 200 "GET" "/requests" $simon $null
Show "Euan's request is still there" 200 "GET" "/requests/$id" $euan $null
Read-Host "Press Enter to start CHECK 2"

Write-Host ""
Write-Host "CHECK 2  API2 Broken Authentication" -ForegroundColor Cyan
Show "Correct login gives a token" 200 "POST" "/auth/login" $null @{ email = $euanEmail; password = $pass }
Show "No token" 401 "GET" "/requests" $null $null
Show "Made-up token" 401 "GET" "/requests" "abc.def.ghi" $null
Show "Wrong password" 401 "POST" "/auth/login" $null @{ email = $euanEmail; password = "wrong-password" }
Show "Gmail address is refused" 400 "POST" "/auth/register" $null @{ name = "Gmail User"; email = "someone$tag@gmail.com"; password = $pass }
Show "Pending tutor cannot use the API" 403 "GET" "/requests" $joaquin $null
Read-Host "Press Enter to start CHECK 3"

Write-Host ""
Write-Host "CHECK 3  API5 Broken Function Level Authorization" -ForegroundColor Cyan
Write-Host "Student tries admin-only functions:"
Show "Euan lists all users" 403 "GET" "/users" $euan $null
Show "Euan deletes another user" 403 "DELETE" "/users/1" $euan $null
Show "Euan makes himself admin" 403 "PATCH" "/users/$euanId" $euan @{ role = "admin" }
Show "Euan approves his own account" 403 "PATCH" "/users/$euanId" $euan @{ verificationStatus = "verified" }
$adminEmail = Read-Host "Type the admin email (press Enter to skip the admin side)"
if ($adminEmail) {
    $adminPass = Read-Host "Type the admin password"
    $pass2 = $pass
    $pass = $adminPass
    $admin = Login $adminEmail
    $pass = $pass2
    Show "Admin lists all users" 200 "GET" "/users" $admin $null
}
Write-Host ""
Write-Host "Done. Every line should say OK." -ForegroundColor Cyan
