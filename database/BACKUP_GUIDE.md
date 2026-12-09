# Database Backup Checklist
1. Run mysqldump before schema migrations.
2. Verify foreign key integrity after restore.
3. Never commit .env or live .sql dumps to GitHub.
