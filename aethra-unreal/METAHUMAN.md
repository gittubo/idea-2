# Make your first MetaHuman (Unreal Engine 5.8)

Goal: one realistic person, made on your PC, sent back so it can be tested in the browser game. Start with **one** person. We only make more once the first one works.

Names in **bold** are what you should see on screen. If something looks different, take a screenshot and send it.

## Before you start

- **PC:** Epic recommends about 32 GB of memory and an NVIDIA RTX 3070 / AMD RX 6800 XT or better with 8 GB of video memory. Less may still work, but slower.
- **Internet and an Epic account:** the skin and the rig are made on Epic's servers.
- **Free disk space:** leave plenty. Avoid the "UE Cine" option below; it makes 1-2 GB per person.

## Part 1: Install

1. Close Unreal. Open the **Epic Games Launcher** and find your 5.8 engine in the library.
2. Click the small arrow next to **Launch**, then **Options**.
3. Tick **MetaHuman Creator Core Data**, click **Apply**, and wait for the download.
4. Open Unreal and create a new blank project called `PeopleTest`. (Don't use the Aethra project yet. This keeps the test simple.)
5. Go to **Edit > Plugins**, search `MetaHuman`, tick **MetaHuman Creator**, and click **Restart Now**.

## Part 2: Make the person

1. In the **Content Browser**, right-click an empty space and choose **MetaHuman > MetaHuman Character**.
2. Name it `MHC_Marcus` (or `MHC_` plus any name) and double-click it.
3. In **Presets**, pick the person closest to what you want.
4. Change the face in **Head and Body**, the skin and eyes in **Materials**, and the hair and clothes in **Hair and Clothing**. For this first test, choose **very short hair** (see "What may not come across").
5. Save.

Finish all changes before the next part. Changing the skin afterwards means downloading it again, and changing the face or body means removing the rig first.

## Part 3: Finish the person

1. In the top toolbar, click **Download Texture Source** and choose **2K**.
2. Click **Create Full Rig** and wait.
3. Open **Assembly**, choose **UE Optimized**, quality **High**, type the name, and click **Assemble**.
4. Click the save icon.

**Checkpoint:** drag the finished character into the level and send a screenshot. This is the version for the Unreal game later.

## Part 4: Export for the browser game

Check the licence first (see below).

Epic moved the export tools into the **Export** section of MetaHuman Creator. Older videos show them in a right-click menu, where they no longer appear.

You need two things: the body, and the skin pictures.

**The body**
1. In MetaHuman Creator, open **Export > Geometry Export**.
2. Turn on **Full Body Skeletal Mesh**, note the **Project Path**, and export.
3. In the **Content Browser**, go to that path, right-click the new skeletal mesh, and choose **Asset Actions > Export**.
4. Save it as `Marcus_body.fbx` (file type **FBX File**).

**The skin**
1. Open **Export > DCC Export**.
2. Choose a folder in **External Path**, and turn on **Bake Makeup** and **Compress in Zip File**.
3. Export. You get a zip.

## Part 5: Send it

Attach `Marcus_body.fbx` and the zip to the chat. If they are too big, say so and we will use a shared folder on your PC instead. Do not upload them to a public website.

## What may not come across

- **Hair and clothes:** Epic's export page does not list either. The first test will show what arrives. If they are missing, they have to be made separately for the browser.
- **Full quality:** the browser version must be made lighter to run smoothly, so it will not look as good as it does in Unreal.

## Using a real face later

MetaHuman can also start from a scan of a real head, using **Import**. Do this after the first test works, and only with your own face or that of someone who has agreed.

## Licence: check this before Part 4

Parts 1-3 are for the Unreal game, so you can do them now. The browser game is less certain, because what we found disagrees:

- Epic's website and press reports (June 2025) say MetaHumans can be used with any engine, free if you earn under $1 million a year, and not for training AI.
- A web search summary of the MetaHuman licence says characters may only go into products as "UE-Only Content", which would mean Unreal only. That may be an older version. We could not open the licence itself.

Sign in to Epic and open https://www.metahuman.com/license . Look for:

1. The date or version at the top.
2. "UE-Only Content", or anything about using MetaHumans in other engines.
3. Anything about giving players the character's files. A browser game downloads them to every player.

Copy those paragraphs into the chat. If the text is unclear, ask Epic before anyone else gets a link to a game with a MetaHuman in it. This is not legal advice.

## Sources

- https://dev.epicgames.com/documentation/metahuman/getting-started-with-metahuman-creator-in-unreal-engine
- https://dev.epicgames.com/documentation/metahuman/creating-a-metahuman-character-in-unreal-engine
- https://dev.epicgames.com/documentation/metahuman/assembly
- https://dev.epicgames.com/documentation/metahuman/metahuman-creator-export-tool-in-unreal-engine
- https://dev.epicgames.com/documentation/metahuman/metahuman-hardware-requirements-in-unreal-engine
- https://dev.epicgames.com/documentation/unreal-engine/fbx-skeletal-mesh-pipeline-in-unreal-engine
- https://www.cgchannel.com/2025/06/you-can-now-sell-metahumans-or-use-them-in-unity-or-godot/
- https://forums.unrealengine.com/t/metahuman-character-data-export-options-missing-export-combined-skel-mesh-save-dna-etc-in-5-8-2/2746933 (Epic staff: the tools moved to the export tab)
- https://digitalproduction.com/2025/06/05/metahumans-graduate-ready-for-unity-godot-and-the-fab-cash-register/
