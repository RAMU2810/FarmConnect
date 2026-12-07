export function emitToUser(req, userId, event, data) {
  req.app.get('io')?.to(`user:${userId}`).emit(event, data);
}
