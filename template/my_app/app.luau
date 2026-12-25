-- My App: the template for App Store VI. It works as it is; change it until it is yours.
-- It has a list, a small game and settings, one on each tab. Keep what you need and delete the rest.
-- The screen is 512 wide and 1024 high. Colours are "rrggbb", or "rrggbbaa" to see through them.

---------------------------------------------------------------- 1. CHANGE THIS
local TITLE = "My App"
local COLOURS = { { "Blue", "0a84ff" }, { "Pink", "ff375f" }, { "Green", "30b158" }, { "Orange", "ff9500" } }
local LIST = {
    { "Visit Ocean Beach", "Best at sunset" },
    { "Win at the casino", "Or at least try" },
    { "Find a fast car", "Give it back later" },
    { "See an alligator", "From far away" },
    { "Call Jason", "He is waiting" },
    { "Buy a new shirt", "With flamingos on it" },
}

---------------------------------------------------------------- 2. WHAT IT REMEMBERS
-- phone.load() gives what phone.save() kept. The first time there is nothing.
local kept = phone.load() or {}
kept.done = kept.done or {}      -- names of the list that are ticked
kept.best = kept.best or 0       -- best score of the game
kept.colour = kept.colour or 1   -- which of COLOURS
if kept.big == nil then kept.big = false end
local function save() phone.save(kept) end

---------------------------------------------------------------- 3. READY-MADE PIECES
local ink, soft, back, card -- set for day or night before each picture
local function colours()
    if phone.dark then ink, soft, back, card = "ffffff", "98989f", "000000", "1c1c1e"
    else ink, soft, back, card = "000000", "6c6c72", "f2f2f7", "ffffff" end
end
local function accent() return (COLOURS[kept.colour] or COLOURS[1])[2] end

-- The title at the top.
local function top(words)
    phone.rect(0, 0, 512, 136, back)
    phone.text(32, 92, words, 46, ink, true)
end
-- A row of a list. `on`: the one chosen. `right`: words at its end.
local function row(y, name, small, on, right)
    phone.rect(24, y, 464, 96, card, 22)
    if on then phone.outline(24, y, 464, 96, accent(), 22, 4) end
    local size = if kept.big then 30 else 26
    local room = if right then 270 else 340
    phone.text(48, if small then y + 34 else y + 48, phone.fit(name, size, true, room), size, ink, true)
    if small then phone.text(48, y + 68, phone.fit(small, 20, false, room), 20, soft) end
    if right then phone.text(464, y + 48, right, 24, accent(), true, 2) end
end
-- A round tick, empty or full.
local function tick(x, y, full)
    if not full then return phone.outline(x - 18, y - 18, 36, 36, soft, 18, 3) end
    phone.circle(x, y, 18, accent())
    phone.line(x - 8, y + 1, x - 2, y + 7, "ffffff", 4)
    phone.line(x - 2, y + 7, x + 9, y - 6, "ffffff", 4)
end
-- A switch.
local function switch(x, y, on)
    phone.rect(x, y - 18, 64, 36, if on then accent() else "8e8e9366", 18)
    phone.circle(if on then x + 46 else x + 18, y, 15, "ffffff")
end
-- A large button.
local function button(y, words)
    phone.rect(56, y, 400, 88, accent(), 44)
    phone.text(256, y + 44, words, 30, "ffffff", true, 1)
end

---------------------------------------------------------------- 4. THE TABS
-- Each has a name, draw() and key(k).
local tabs = {}

-- ---- a list with ticks
local at, scroll = 1, 0
tabs[1] = { name = "List" }
tabs[1].key = function(k)
    if k == "down" then at = math.min(#LIST, at + 1)
    elseif k == "up" then at = math.max(1, at - 1)
    elseif k == "a" and LIST[at] then
        local name = LIST[at][1]
        kept.done[name] = if kept.done[name] then nil else true
        save()
    end
end
tabs[1].draw = function()
    local n = 0
    for i, item in LIST do
        local y = 152 + (i - 1) * 108 - scroll
        row(y, item[1], item[2], i == at)
        tick(446, y + 48, kept.done[item[1]])
        if kept.done[item[1]] then n += 1 end
    end
    top(TITLE)
    phone.text(480, 92, `{n} of {#LIST}`, 24, soft, false, 2)
end

-- ---- a game: press A as often as you can in five seconds
local left, score = 0, 0
tabs[2] = { name = "Play" }
tabs[2].key = function(k)
    if k ~= "a" then return end
    if left > 0 then score += 1 elseif left <= -1 or score == 0 then left, score = 5, 0 end
end
tabs[2].update = function(dt)
    if left <= -1 then return end
    local before = left
    left -= dt
    if before > 0 and left <= 0 and score > kept.best then kept.best = score save() end
end
tabs[2].draw = function()
    top("Play")
    phone.rect(56, 200, 400, 380, card, 36)
    phone.text(256, 340, tostring(score), 130, ink, true, 1)
    phone.text(256, 450, `Best {kept.best}`, 28, soft, false, 1)
    phone.rect(96, 520, 320, 14, "8e8e9340", 7) -- the time left
    phone.rect(96, 520, 320 * math.max(0, left / 5), 14, accent(), 7)
    button(640, if left > 0 then "A, again and again!" else "A  Start")
end

-- ---- settings
local set = 1
tabs[3] = { name = "Settings" }
tabs[3].key = function(k)
    if k == "down" then set = math.min(3, set + 1)
    elseif k == "up" then set = math.max(1, set - 1)
    elseif k == "a" then
        if set == 1 then kept.colour = kept.colour % #COLOURS + 1
        elseif set == 2 then kept.big = not kept.big
        else kept.done, kept.best = {}, 0 end
        save()
    end
end
tabs[3].draw = function()
    top("Settings")
    row(152, "Colour", nil, set == 1, (COLOURS[kept.colour] or COLOURS[1])[1])
    row(260, "Larger words", nil, set == 2)
    switch(400, 308, kept.big)
    row(368, "Start over", "Ticks and best score", set == 3)
end

---------------------------------------------------------------- 5. THE APP
local app, now = {}, 1

-- A button: "up" "down" "left" "right" "a" "b" "x" "y" "l1" "r1".
-- "b" closes the app by itself. Return true to stay open, for example to go back a page.
function app.key(k)
    if k == "right" or k == "r1" then now = now % #tabs + 1
    elseif k == "left" or k == "l1" then now = (now - 2) % #tabs + 1
    else tabs[now].key(k) end
end

-- Before every picture. dt: seconds since the last one.
function app.update(dt)
    if tabs[now].update then tabs[now].update(dt) end
    -- the list follows the one chosen
    local want = math.clamp((at - 4) * 108, 0, math.max(0, #LIST * 108 - 740))
    scroll += (want - scroll) * math.min(1, dt * 14)
end

-- The picture. All of it is drawn again every time; what comes later is on top.
function app.draw()
    colours()
    phone.rect(0, 0, 512, 1024, back)
    tabs[now].draw()
    phone.rect(0, 908, 512, 116, card)
    phone.rect(0, 908, 512, 2, "8e8e9340")
    for i, t in tabs do
        local x = 512 / #tabs * (i - 0.5)
        if i == now then phone.rect(x - 26, 928, 52, 6, accent(), 3) end
        phone.text(x, 962, t.name, 24, if i == now then accent() else soft, i == now, 1)
    end
end

return app
