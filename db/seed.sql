-- Dummy users for local development only. Every password is password123 and every
-- security answer is spider-man.
-- Safe to run more than once: existing usernames are skipped.
set time_zone = '+00:00';

insert ignore into users (username, password_hash, security_answer_hash, role, display_name, bio, pronouns, grade, school) values
  ('ms_rivera', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'teacher', 'Elena Rivera', 'Teaches algebra and calculus.', 'she/her', '10th-12th grade', 'Westwood High School'),
  ('mr_okafor', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'teacher', 'Daniel Okafor', 'Teaches physics and robotics club.', 'he/him', '11th-12th grade', 'Westwood High School'),
  ('dr_chen', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'teacher', 'Wei Chen', 'Teaches computer science.', 'they/them', '9th-12th grade', 'Westwood High School'),
  ('alex_kim', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Alex Kim', 'Likes math and basketball.', 'he/him', '11th grade', 'Westwood High School'),
  ('priya_patel', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Priya Patel', 'Debate team captain.', 'she/her', '12th grade', 'Westwood High School'),
  ('jordan_lee', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Jordan Lee', 'Plays cello in the school orchestra.', 'they/them', '10th grade', 'Westwood High School'),
  ('maya_garcia', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Maya Garcia', 'Wants to study marine biology.', 'she/her', '11th grade', 'Westwood High School'),
  ('noah_brown', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Noah Brown', 'Runs cross country.', 'he/him', '9th grade', 'Westwood High School'),
  ('sara_ali', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Sara Ali', 'Editor of the school newspaper.', 'she/her', '12th grade', 'Westwood High School'),
  ('liam_nguyen', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Liam Nguyen', 'Building a game in Python.', 'he/him', '10th grade', 'Westwood High School'),
  ('emma_wilson', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Emma Wilson', 'Volunteers at the animal shelter.', 'she/her', '9th grade', 'Westwood High School'),
  ('omar_hassan', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Omar Hassan', 'Robotics club member.', 'he/him', '11th grade', 'Westwood High School'),
  ('chloe_davis', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Chloe Davis', null, null, '10th grade', null),
  ('ben_cohen', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', null, null, null, null, null),
  ('tara_singh', '$2b$10$VVSKJVgfa00Y5MmC5VNbsOIyXVtEs2JcS.sLEogbTxqJishX2nkze', '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci', 'student', 'Tara Singh', 'Enjoys chemistry labs.', 'she/her', '12th grade', 'Westwood High School');

-- The dummy teachers are already active, so they can create classes without a teacher code.
update users set teacher_active = true where username in ('ms_rivera', 'mr_okafor', 'dr_chen');
