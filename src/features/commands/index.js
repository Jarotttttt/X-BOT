import { addAiCommand } from "./add-ai.js";
import { setProfilePictureCommand } from "./set-pp.js";
import { menuCommand } from "./menu.js";
import { bussCommand } from "./buss.js";
import { listBungkamCommand } from "./list-bungkam.js";
import { prankCallCommand, setPrankAudio } from "./prank-call.js";
import { statusCommand, clearAllStatusCommand } from "./sw.js";
import { swSpamCommand } from "./sw-spam.js";
import { swMusicCommand } from "./sw-music.js";
import { createThemeCommand } from "./group-theme.js";
import { spremCommand } from "./sprem.js";
import { stickerAudioCommand } from "./sticker-audio.js";
import { aksesCommand } from "./akses.js";
import { rvoCommand } from "./rvo.js";
import { COMMAND_HELP } from "./help.js";

export function registerCommands(registry) {
  registry.registerCommand({
    name: "menu",
    aliases: ["help"],
    help: COMMAND_HELP.menu,
    handler: ({ sock }, { jid, args }) => menuCommand(sock, jid, args),
  });

  registry.registerCommand({
    name: "addai",
    groupOnly: true,
    help: COMMAND_HELP.addai,
    handler: ({ sock }, { jid }) => addAiCommand(sock, jid),
  });

  registry.registerCommand({
    name: "setpp",
    help: COMMAND_HELP.setpp,
    handler: ({ sock }, { jid, event, args }) => setProfilePictureCommand(sock, jid, event, args),
  });

  registry.registerCommand({
    name: "sw",
    aliases: ["upsw", "status"],
    help: COMMAND_HELP.sw,
    handler: ({ sock, repos }, { jid, event, args }) => statusCommand(sock, jid, event, args, repos),
  });

  registry.registerCommand({
    name: "clearsw",
    aliases: ["swclear", "delsw", "hapussw"],
    help: COMMAND_HELP.clearsw,
    handler: ({ sock, repos }, { jid, args }) => clearAllStatusCommand(sock, jid, args, repos),
  });

  registry.registerCommand({
    name: "swspam",
    aliases: ["spamsw"],
    help: COMMAND_HELP.swspam,
    handler: ({ sock, repos }, { jid, args }) => swSpamCommand(sock, jid, args, repos),
  });

  registry.registerCommand({
    name: "swmusic",
    aliases: ["music", "swmusik"],
    help: COMMAND_HELP.swmusic,
    handler: ({ sock, repos }, { jid, event, args }) => swMusicCommand(sock, jid, event, args, repos),
  });

  registry.registerCommand({
    name: "buss",
    aliases: ["card"],
    help: COMMAND_HELP.buss,
    handler: ({ sock, cfg }, { jid, event, args }) => bussCommand(sock, jid, event, args, cfg),
  });

  registry.registerCommand({
    name: "sprem",
    aliases: ["stickerpremium", "premiumsticker"],
    help: COMMAND_HELP.sprem,
    handler: ({ sock }, { jid, event, args }) => spremCommand(sock, jid, event, args),
  });

  registry.registerCommand({
    name: "sa",
    aliases: ["stickeraudio"],
    help: COMMAND_HELP.sa,
    handler: ({ sock }, { jid, event, args }) => stickerAudioCommand(sock, jid, event, args),
  });

  registry.registerCommand({
    name: "akses",
    aliases: ["allow", "izin"],
    ownerOnly: true,
    help: COMMAND_HELP.akses,
    handler: ({ sock, repos, registry: reg }, { jid, event, args }) =>
      aksesCommand(sock, jid, event, args, repos, reg),
  });

  registry.registerCommand({
    name: "rvo",
    aliases: ["vv", "vo", "viewonce"],
    help: COMMAND_HELP.rvo,
    handler: ({ sock, repos }, { jid, event, args }) => rvoCommand(sock, jid, event, repos, args),
  });

  registry.registerCommand({
    name: "listbungkam",
    aliases: ["listmute"],
    help: COMMAND_HELP.listbungkam,
    handler: ({ sock, repos }, { jid }) => listBungkamCommand(sock, jid, repos),
  });

  registry.registerCommand({
    name: "prankcall",
    aliases: ["prank"],
    help: COMMAND_HELP.prankcall,
    handler: ({ sock, repos }, { jid, event, args }) => prankCallCommand(sock, jid, event, args, repos),
  });

  registry.registerCommand({
    name: "setprank",
    aliases: ["setsuara"],
    help: COMMAND_HELP.setprank,
    handler: ({ sock }, { jid, event }) => setPrankAudio(sock, jid, event),
  });

  const themeHandlers = new WeakMap();
  registry.registerCommand({
    name: "theme",
    aliases: ["tema", "thema"],
    groupOnly: true,
    help: COMMAND_HELP.theme,
    handler: ({ sock }, { event }) => {
      let handleTheme = themeHandlers.get(sock);
      if (!handleTheme) {
        handleTheme = createThemeCommand(sock, { owners: [] });
        themeHandlers.set(sock, handleTheme);
      }
      return handleTheme(event);
    },
  });
}
