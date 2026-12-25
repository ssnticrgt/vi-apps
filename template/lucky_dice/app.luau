-- Lucky Dice: an example app for App Store VI.
-- The screen is 512 wide and 1024 high. Colours are "rrggbb", or "rrggbbaa" to see through them.

-- What was kept the last time. The first time there is nothing, so we start with zeros.
local kept = phone.load() or {}
local rolls, best, streak = kept.rolls or 0, kept.best or 0, 0
local a, b = 6, 6
local rolling = 0 -- seconds left of the roll

local app = {}

-- A button was pressed: "up" "down" "left" "right" "a" "b" "x" "y" "l1" "r1".
-- "b" closes the app by itself. Return true to keep it open instead.
function app.key(k)
    if k == "a" and rolling <= 0 then
        rolling = 0.7
    elseif k == "x" then
        rolls, best, streak = 0, 0, 0
        phone.save({ rolls = rolls, best = best })
    end
end

-- Before every picture. dt: the seconds since the last one.
function app.update(dt)
    if rolling <= 0 then return end
    rolling -= dt
    a, b = math.random(6), math.random(6)
    if rolling <= 0 then -- it stops here
        rolls += 1
        streak = if a == b then streak + 1 else 0
        best = math.max(best, streak)
        phone.save({ rolls = rolls, best = best })
    end
end

-- Where the dots of a die go, from -1 to 1.
local DOTS = {
    { { 0, 0 } },
    { { -1, -1 }, { 1, 1 } },
    { { -1, -1 }, { 0, 0 }, { 1, 1 } },
    { { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } },
    { { -1, -1 }, { 1, -1 }, { 0, 0 }, { -1, 1 }, { 1, 1 } },
    { { -1, -1 }, { 1, -1 }, { -1, 0 }, { 1, 0 }, { -1, 1 }, { 1, 1 } },
}
local function die(x, y, n)
    if rolling > 0 then y += math.sin(phone.time * 40 + x) * 14 end
    phone.rect(x - 88, y - 80, 176, 176, "00000030", 40) -- its shadow
    phone.rect(x - 88, y - 88, 176, 176, "ffffff", 40)
    for _, d in DOTS[n] do phone.circle(x + d[1] * 48, y + d[2] * 48, 17, "d6245f") end
end

-- The picture. All of it is drawn again every time.
function app.draw()
    local ink = if phone.dark then "ffffff" else "1c1c1e"
    phone.rect(0, 0, 512, 1024, if phone.dark then "16060e" else "ffe9f0")
    phone.text(256, 120, "Lucky Dice", 46, ink, true, 1) -- 1: x is the middle of the words
    die(146, 400, a)
    die(366, 400, b)
    local words = if rolling > 0 then "..." elseif rolls == 0 then "Press A to roll" elseif a == b then "Doubles!" else tostring(a + b)
    phone.text(256, 600, words, 44, if a == b and rolls > 0 then "e0286a" else ink, true, 1)
    phone.rect(40, 700, 432, 150, if phone.dark then "2c1420" else "ffffff", 28)
    phone.text(148, 752, tostring(rolls), 44, ink, true, 1)
    phone.text(148, 806, "Rolls", 22, "98989f", false, 1)
    phone.text(364, 752, tostring(best), 44, ink, true, 1)
    phone.text(364, 806, "Best streak", 22, "98989f", false, 1)
    phone.text(256, 930, "A  Roll     X  Start over     B  Close", 21, "98989f", false, 1)
end

return app
