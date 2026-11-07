-- Dummy users for local development only. Every password is password123.
-- Safe to run more than once: existing usernames are skipped.
set time_zone = '+00:00';

insert ignore into users (username, password_hash, role, display_name, bio) values
  ('ms_rivera', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'teacher', 'Elena Rivera', 'Teaches algebra and calculus.'),
  ('mr_okafor', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'teacher', 'Daniel Okafor', 'Teaches physics and robotics club.'),
  ('dr_chen', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'teacher', 'Wei Chen', 'Teaches computer science.'),
  ('alex_kim', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Alex Kim', 'Likes math and basketball.'),
  ('priya_patel', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Priya Patel', 'Debate team captain.'),
  ('jordan_lee', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Jordan Lee', 'Plays cello in the school orchestra.'),
  ('maya_garcia', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Maya Garcia', 'Wants to study marine biology.'),
  ('noah_brown', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Noah Brown', 'Runs cross country.'),
  ('sara_ali', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Sara Ali', 'Editor of the school newspaper.'),
  ('liam_nguyen', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Liam Nguyen', 'Building a game in Python.'),
  ('emma_wilson', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Emma Wilson', 'Volunteers at the animal shelter.'),
  ('omar_hassan', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Omar Hassan', 'Robotics club member.'),
  ('chloe_davis', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Chloe Davis', null),
  ('ben_cohen', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', null, null),
  ('tara_singh', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', 'student', 'Tara Singh', 'Enjoys chemistry labs.');
