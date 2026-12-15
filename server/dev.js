// Geliştirme/önizleme girişi (Windows dahil her sistemde): örnek deprem düğmesi açılır, yönetici şifresi "admin".
process.env.DEV = '1';
process.env.POLL_DISABLED ??= '';
await import('./index.js');
