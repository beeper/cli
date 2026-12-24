import Command0 from './commands/accounts/add.js'
import Command1 from './commands/accounts/list.js'
import Command2 from './commands/accounts/remove.js'
import Command3 from './commands/accounts/show.js'
import Command4 from './commands/accounts/use.js'
import Command5 from './commands/api/get.js'
import Command6 from './commands/api/post.js'
import Command7 from './commands/api/request.js'
import Command8 from './commands/auth/email/response.js'
import Command9 from './commands/auth/email/start.js'
import Command10 from './commands/auth/logout.js'
import Command11 from './commands/auth/status.js'
import Command12 from './commands/autocomplete.js'
import Command13 from './commands/bridges/list.js'
import Command14 from './commands/bridges/show.js'
import Command15 from './commands/chats/archive.js'
import Command16 from './commands/chats/avatar.js'
import Command17 from './commands/chats/create.js'
import Command18 from './commands/chats/description.js'
import Command19 from './commands/chats/disappear.js'
import Command20 from './commands/chats/draft.js'
import Command21 from './commands/chats/focus.js'
import Command22 from './commands/chats/list.js'
import Command23 from './commands/chats/mark-read.js'
import Command24 from './commands/chats/mark-unread.js'
import Command25 from './commands/chats/mute.js'
import Command26 from './commands/chats/notify-anyway.js'
import Command27 from './commands/chats/pin.js'
import Command28 from './commands/chats/priority.js'
import Command29 from './commands/chats/remind.js'
import Command30 from './commands/chats/rename.js'
import Command31 from './commands/chats/search.js'
import Command32 from './commands/chats/show.js'
import Command33 from './commands/chats/start.js'
import Command34 from './commands/chats/unarchive.js'
import Command35 from './commands/chats/unmute.js'
import Command36 from './commands/chats/unpin.js'
import Command37 from './commands/chats/unremind.js'
import Command38 from './commands/completion.js'
import Command39 from './commands/config/get.js'
import Command40 from './commands/config/path.js'
import Command41 from './commands/config/reset.js'
import Command42 from './commands/config/set.js'
import Command43 from './commands/contacts/list.js'
import Command44 from './commands/contacts/search.js'
import Command45 from './commands/contacts/show.js'
import Command46 from './commands/docs.js'
import Command47 from './commands/doctor.js'
import Command48 from './commands/export.js'
import Command49 from './commands/install/desktop.js'
import Command50 from './commands/install/server.js'
import Command51 from './commands/man.js'
import Command52 from './commands/media/download.js'
import Command53 from './commands/messages/context.js'
import Command54 from './commands/messages/delete.js'
import Command55 from './commands/messages/edit.js'
import Command56 from './commands/messages/export.js'
import Command57 from './commands/messages/list.js'
import Command58 from './commands/messages/search.js'
import Command59 from './commands/messages/show.js'
import Command60 from './commands/plugins.js'
import Command61 from './commands/plugins/available.js'
import Command62 from './commands/presence.js'
import Command63 from './commands/rpc.js'
import Command64 from './commands/send/file.js'
import Command65 from './commands/send/react.js'
import Command66 from './commands/send/sticker.js'
import Command67 from './commands/send/text.js'
import Command68 from './commands/send/unreact.js'
import Command69 from './commands/send/voice.js'
import Command70 from './commands/setup.js'
import Command71 from './commands/status.js'
import Command72 from './commands/targets/add/desktop.js'
import Command73 from './commands/targets/add/remote.js'
import Command74 from './commands/targets/add/server.js'
import Command75 from './commands/targets/disable.js'
import Command76 from './commands/targets/enable.js'
import Command77 from './commands/targets/list.js'
import Command78 from './commands/targets/logs.js'
import Command79 from './commands/targets/remove.js'
import Command80 from './commands/targets/restart.js'
import Command81 from './commands/targets/show.js'
import Command82 from './commands/targets/start.js'
import Command83 from './commands/targets/status.js'
import Command84 from './commands/targets/stop.js'
import Command85 from './commands/targets/use.js'
import Command86 from './commands/update.js'
import Command87 from './commands/verify.js'
import Command88 from './commands/verify/approve.js'
import Command89 from './commands/verify/cancel.js'
import Command90 from './commands/verify/list.js'
import Command91 from './commands/verify/qr-confirm.js'
import Command92 from './commands/verify/qr-scan.js'
import Command93 from './commands/verify/recovery-key.js'
import Command94 from './commands/verify/reset-recovery-key.js'
import Command95 from './commands/verify/sas.js'
import Command96 from './commands/verify/sas-confirm.js'
import Command97 from './commands/verify/show.js'
import Command98 from './commands/verify/start.js'
import Command99 from './commands/verify/status.js'
import Command100 from './commands/version.js'
import Command101 from './commands/watch.js'

export const commands = {
  'accounts': Command1,
  'accounts:add': Command0,
  'accounts:chats': Command22,
  'accounts:list': Command1,
  'accounts:remove': Command2,
  'accounts:show': Command3,
  'accounts:use': Command4,
  'api:get': Command5,
  'api:post': Command6,
  'api:request': Command7,
  'auth:email:response': Command8,
  'auth:email:start': Command9,
  'auth:logout': Command10,
  'auth:status': Command11,
  'autocomplete': Command12,
  'bridges': Command13,
  'bridges:list': Command13,
  'bridges:show': Command14,
  'chats': Command22,
  'chats:archive': Command15,
  'chats:avatar': Command16,
  'chats:create': Command17,
  'chats:description': Command18,
  'chats:disappear': Command19,
  'chats:draft': Command20,
  'chats:focus': Command21,
  'chats:list': Command22,
  'chats:mark-read': Command23,
  'chats:mark-unread': Command24,
  'chats:mute': Command25,
  'chats:notify-anyway': Command26,
  'chats:pin': Command27,
  'chats:priority': Command28,
  'chats:remind': Command29,
  'chats:rename': Command30,
  'chats:search': Command31,
  'chats:show': Command32,
  'chats:start': Command33,
  'chats:unarchive': Command34,
  'chats:unmute': Command35,
  'chats:unpin': Command36,
  'chats:unremind': Command37,
  'completion': Command38,
  'config:get': Command39,
  'config:path': Command40,
  'config:reset': Command41,
  'config:set': Command42,
  'contacts': Command43,
  'contacts:list': Command43,
  'contacts:search': Command44,
  'contacts:show': Command45,
  'docs': Command46,
  'doctor': Command47,
  'export': Command48,
  'install:desktop': Command49,
  'install:server': Command50,
  'man': Command51,
  'media:download': Command52,
  'messages:context': Command53,
  'messages:delete': Command54,
  'messages:edit': Command55,
  'messages:export': Command56,
  'messages:list': Command57,
  'messages:search': Command58,
  'messages:show': Command59,
  'plugins': Command60,
  'plugins:available': Command61,
  'presence': Command62,
  'rpc': Command63,
  'send:file': Command64,
  'send:react': Command65,
  'send:sticker': Command66,
  'send:text': Command67,
  'send:unreact': Command68,
  'send:voice': Command69,
  'setup': Command70,
  'status': Command71,
  'targets': Command77,
  'targets:add:desktop': Command72,
  'targets:add:remote': Command73,
  'targets:add:server': Command74,
  'targets:disable': Command75,
  'targets:enable': Command76,
  'targets:list': Command77,
  'targets:logs': Command78,
  'targets:remove': Command79,
  'targets:restart': Command80,
  'targets:show': Command81,
  'targets:start': Command82,
  'targets:status': Command83,
  'targets:stop': Command84,
  'targets:use': Command85,
  'update': Command86,
  'verify': Command87,
  'verify:approve': Command88,
  'verify:cancel': Command89,
  'verify:list': Command90,
  'verify:qr-confirm': Command91,
  'verify:qr-scan': Command92,
  'verify:recovery-key': Command93,
  'verify:reset-recovery-key': Command94,
  'verify:sas': Command95,
  'verify:sas-confirm': Command96,
  'verify:show': Command97,
  'verify:start': Command98,
  'verify:status': Command99,
  'version': Command100,
  'watch': Command101,
}
