import {randomUUID} from 'node:crypto';
import {generateWeeklyDates} from '../src/date.js';

export const getCurrentLocalDateTime = (now = new Date()) => {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
};

export const isBookingNotStarted = (booking, current = getCurrentLocalDateTime()) =>
  booking.date > current.date || (booking.date === current.date && booking.startTime > current.time);

export function listBookings(db, owner) {
  const baseQuery = `
    SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title, b.date,
           b.start_time AS startTime, b.end_time AS endTime, b.status, b.series_id AS seriesId
    FROM bookings b
    JOIN rooms r ON r.id = b.room_id
  `;
  return owner
    ? db.prepare(`${baseQuery} WHERE b.owner = ? ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all(owner)
    : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all();
}

export function createBooking(db, payload) {
  const {
    roomId,
    owner,
    title,
    date,
    startTime,
    endTime,
    repeatWeekly = false,
    weeks,
    skipConflicts = false,
  } = payload || {};

  const isValidDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
  if (!roomId || !owner || !title || !isValidDate || !startTime || !endTime || endTime <= startTime) {
    return {status: 400, body: {error: 'Thông tin chưa hợp lệ'}};
  }

  const clashStmt = db.prepare(
    "SELECT id FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' AND start_time < ? AND end_time > ?",
  );

  if (!repeatWeekly) {
    const clash = clashStmt.get(roomId, date, endTime, startTime);
    if (clash) return {status: 409, body: {error: 'Phòng đã có người đặt trong giờ này'}};
    db.prepare(
      "INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?, 'booked')",
    ).run(roomId, owner, title, date, startTime, endTime);
    return {status: 201, body: {ok: true}};
  }

  if (!Number.isInteger(weeks) || weeks < 2 || weeks > 12) {
    return {status: 400, body: {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'}};
  }

  const candidateDates = generateWeeklyDates(date, weeks);
  const conflictDates = [];
  const availableDates = [];
  for (const candidateDate of candidateDates) {
    if (clashStmt.get(roomId, candidateDate, endTime, startTime)) {
      conflictDates.push(candidateDate);
    } else {
      availableDates.push(candidateDate);
    }
  }

  if (availableDates.length === 0) {
    return {status: 409, body: {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'}};
  }

  if (conflictDates.length > 0 && !skipConflicts) {
    return {
      status: 409,
      body: {
        error: 'Một số tuần đã có lịch đặt',
        partialConflict: true,
        conflictDates,
        availableDates,
      },
    };
  }

  const seriesId = randomUUID();
  const insertStmt = db.prepare(
    "INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status, series_id) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)",
  );
  db.exec('BEGIN');
  try {
    for (const availableDate of availableDates) {
      insertStmt.run(roomId, owner, title, availableDate, startTime, endTime, seriesId);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return {
    status: 201,
    body: {
      ok: true,
      createdCount: availableDates.length,
      seriesId,
      dates: availableDates,
    },
  };
}

export function cancelBooking(db, bookingId, scope = 'single') {
  const existing = db
    .prepare('SELECT id, status, series_id AS seriesId, date, start_time AS startTime FROM bookings WHERE id = ?')
    .get(bookingId);
  if (!existing) return {status: 404, body: {error: 'Không tìm thấy lịch đặt'}};

  const current = getCurrentLocalDateTime();
  let cancelledIds = [];
  if (scope === 'following' && existing.seriesId) {
    const candidates = db
      .prepare(
        "SELECT id, date, start_time AS startTime FROM bookings WHERE series_id = ? AND date >= ? AND status = 'booked' ORDER BY date ASC, id ASC",
      )
      .all(existing.seriesId, existing.date);
    cancelledIds = candidates.filter((row) => isBookingNotStarted(row, current)).map((row) => row.id);
    if (candidates.length > 0 && cancelledIds.length === 0) {
      return {status: 409, body: {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'}};
    }
    if (cancelledIds.length > 0) {
      const placeholders = cancelledIds.map(() => '?').join(', ');
      db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE id IN (${placeholders})`).run(...cancelledIds);
    }
  } else {
    if (!isBookingNotStarted(existing, current)) {
      return {status: 409, body: {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'}};
    }
    if (existing.status === 'booked') {
      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);
      cancelledIds = [bookingId];
    }
  }

  return {status: 200, body: {ok: true, id: bookingId, status: 'cancelled', cancelledIds}};
}
