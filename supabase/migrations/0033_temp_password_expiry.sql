-- When an emailed temporary password stops working. Written by the server only; nobody can read it from the browser.
alter table profiles add column temp_password_expires_at timestamptz;
