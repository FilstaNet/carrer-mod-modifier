# How to install and start the Modifier

You need the game (**RL Career Hub**) already installed. The Modifier is one small file that finds the game and starts it. It never changes the game itself, so you can always play the normal game too.

## 1. Download the Modifier
1. Open the releases page: https://github.com/FilstaNet/carrer-mod-modifier/releases
2. At the top is the newest version (it says **Latest**). Under it, click **Assets** if the list is hidden.
3. Click the file that ends in **.exe** (`RL Career Hub - Modifier.exe`). It downloads like any other file, usually to your **Downloads** folder.

You do not need a GitHub account.

## 2. Keep it anywhere
Put **RL Career Hub - Modifier.exe** where you like, for example in your Documents. It finds the installed game by itself.

If it says the game was not found, move the file into the game folder, next to **RL Career Hub.exe** (right-click the game's icon, then **Open file location**).

## 3. Start the game with the Modifier
1. Close the game if it is open.
2. Double-click **RL Career Hub - Modifier.exe** (not the normal game icon).
   Tip: right-click it, **Send to**, **Desktop (create shortcut)**, to start it from the desktop.
3. The game opens as usual. Pass the beta screen. The Modifier attaches by itself; there is nothing to click.
4. Start a **new Manager Career**. On the club-select screen use the **TIER A / TIER B** buttons at the top left.

Every time you want the Modifier features, start the game with the Modifier file. The normal game icon gives you the normal game.

## Updating
When a new version is out, a window appears in the game asking **Update now** or **Later**. Nothing is installed unless you click **Update now**.

If the update fails (this can happen when the Modifier is in `C:\Program Files`, where Windows blocks changes), move it to a folder such as Documents, or download the new **.exe** from the releases page and replace the old one.

If a window says your game version differs from the one the Modifier was made for, update whichever is older.

## If something goes wrong
| Problem | What to do |
|---|---|
| Windows says "Windows protected your PC" | The file is not signed. Click **More info**, then **Run anyway**. |
| "RL Career Hub was not found" | Move the Modifier into the game folder. See step 2. |
| "RL Career Hub is already running" | Close the game, then start the Modifier. |
| "The mod could not attach to the game" | Close every copy of the game and try again. |
| "The Modifier is already starting" | Pass the game's start screen. If nothing happens, close the game, wait a few seconds and start again. |
| No TIER A / TIER B buttons | The career is old. Start a **new** career. |
| Something looks wrong | Close everything and start the game with the normal icon. The original game is untouched. |

## Good to know
- Old saves still open but have no Tier B. Saves made with the Modifier should be played with the Modifier.
- To remove the Modifier: delete the **.exe**, and the folder `%LOCALAPPDATA%\RLCareerHubTiersMod` (about 90 MB; paste that into the File Explorer address bar).
- Player Career is not available; Tier B is played as Manager Career.
