/**
 * Nomes dos eventos Socket.IO, compartilhados entre app e servidor (api-conventions.md).
 * Cada evento vai nos dois sentidos: o cliente envia e o servidor repassa ao outro aparelho.
 */
export const SOCKET_EVENTS = {
  messageNew: 'message:new',
  messageRead: 'message:read',
  vaultNew: 'vault:new',
  drawingStroke: 'drawing:stroke',
  drawingClear: 'drawing:clear',
  drawingState: 'drawing:state',
  locationUpdate: 'location:update',
  locationState: 'location:state',
  locationPause: 'location:pause',
  locationPaused: 'location:paused',
  sosTrigger: 'sos:trigger',
  sosLocation: 'sos:location',
  sosResolve: 'sos:resolve',
  sosState: 'sos:state',
  listItemUpdated: 'list:item-updated',
  listState: 'list:state',
  moodUpdate: 'mood:update',
  moodState: 'mood:state',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
