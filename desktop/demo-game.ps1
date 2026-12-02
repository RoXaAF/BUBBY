Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$game = [System.Windows.Forms.Form]::new()
$game.Text = 'BUBBY Demo Game'
$game.ClientSize = [System.Drawing.Size]::new(460, 250)
$game.StartPosition = 'CenterScreen'
$game.BackColor = [System.Drawing.Color]::Honeydew
$title = [System.Windows.Forms.Label]::new()
$title.Text = 'Catch the star'
$title.Font = [System.Drawing.Font]::new('Segoe UI', 20)
$title.SetBounds(25, 20, 340, 45)
$score = [System.Windows.Forms.Label]::new()
$score.Text = 'Stars caught: 0'
$score.SetBounds(28, 78, 200, 30)
$star = [System.Windows.Forms.Button]::new()
$star.Text = 'Catch!'
$star.SetBounds(190, 150, 90, 42)
$script:points = 0
$star.Add_Click({
    $script:points += 1
    $score.Text = "Stars caught: $script:points"
    $star.Location = [System.Drawing.Point]::new((Get-Random -Minimum 25 -Maximum 340), (Get-Random -Minimum 110 -Maximum 198))
})
$game.Controls.AddRange(@($title, $score, $star))
[System.Windows.Forms.Application]::Run($game)
