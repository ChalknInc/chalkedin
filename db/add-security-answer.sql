-- Adds the security answer to a database made before security questions were added.
-- Existing accounts never chose an answer, so every one of them is set to "spider-man".
-- Run once: mysql -u root chalkedin < db/add-security-answer.sql
alter table users add column security_answer_hash varchar(255) after password_hash;

update users
   set security_answer_hash = '$2b$10$cNt8BSKn0/qc.8klSpWSj.0ip7km3xMyN6NjFv1ySvvE6K.Cq68ci'
 where security_answer_hash is null;
