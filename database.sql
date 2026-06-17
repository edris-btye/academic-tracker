-- =============================================
-- Academic Tracker Database Setup
-- Run this in phpMyAdmin
-- =============================================

CREATE DATABASE IF NOT EXISTS academic_tracker;
USE academic_tracker;

-- Users (teachers/admins)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'teacher') DEFAULT 'teacher',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Students
CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_no VARCHAR(20) NOT NULL UNIQUE,
    full_name VARCHAR(100) NOT NULL,
    class VARCHAR(30) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Subjects
CREATE TABLE IF NOT EXISTS subjects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    code VARCHAR(20) NOT NULL UNIQUE
);

-- Grades
CREATE TABLE IF NOT EXISTS grades (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    subject_id INT NOT NULL,
    score DECIMAL(5,2) NOT NULL,
    grade_letter VARCHAR(2),
    term VARCHAR(20) DEFAULT 'Term 1',
    recorded_by INT,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    FOREIGN KEY (recorded_by) REFERENCES users(id)
);

-- ── Seed Data ────────────────────────────────

-- Admin user: password = edris@kiggundu32
INSERT INTO users (username, email, password, role) VALUES
('edris', 'edris@example.com', '$2b$10$buZsHE5ss6vcGBWiBfNu4.bIB9OYu585zD7cev2VjYQ5hMOu37EfC', 'admin');

-- Subjects
INSERT INTO subjects (name, code) VALUES
('Mathematics', 'MATH'),
('English', 'ENG'),
('Physics', 'PHY'),
('Chemistry', 'CHEM'),
('Computer Science', 'CS'),
('Biology', 'BIO');

-- Students
INSERT INTO students (student_no, full_name, class) VALUES
('STU001', 'Alice Nakato', 'S4A'),
('STU002', 'Brian Ssemanda', 'S4A'),
('STU003', 'Carol Atim', 'S4B'),
('STU004', 'David Okello', 'S4B'),
('STU005', 'Eva Namukasa', 'S4A'),
('STU006', 'Frank Mugisha', 'S4C'),
('STU007', 'Grace Akello', 'S4C'),
('STU008', 'Henry Tumwine', 'S4B');

-- Sample grades
INSERT INTO grades (student_id, subject_id, score, grade_letter, term, recorded_by) VALUES
(1, 1, 88, 'A', 'Term 1', 1), (1, 2, 76, 'B', 'Term 1', 1),
(1, 3, 91, 'A', 'Term 1', 1), (1, 4, 83, 'A', 'Term 1', 1),
(1, 5, 95, 'A', 'Term 1', 1), (1, 6, 79, 'B', 'Term 1', 1),
(2, 1, 65, 'C', 'Term 1', 1), (2, 2, 70, 'B', 'Term 1', 1),
(2, 3, 58, 'D', 'Term 1', 1), (2, 4, 72, 'B', 'Term 1', 1),
(2, 5, 80, 'A', 'Term 1', 1), (2, 6, 61, 'C', 'Term 1', 1),
(3, 1, 92, 'A', 'Term 1', 1), (3, 2, 88, 'A', 'Term 1', 1),
(3, 3, 85, 'A', 'Term 1', 1), (3, 4, 90, 'A', 'Term 1', 1),
(3, 5, 78, 'B', 'Term 1', 1), (3, 6, 94, 'A', 'Term 1', 1),
(4, 1, 55, 'D', 'Term 1', 1), (4, 2, 60, 'C', 'Term 1', 1),
(4, 3, 48, 'F', 'Term 1', 1), (4, 4, 63, 'C', 'Term 1', 1),
(4, 5, 70, 'B', 'Term 1', 1), (4, 6, 52, 'D', 'Term 1', 1),
(5, 1, 77, 'B', 'Term 1', 1), (5, 2, 82, 'A', 'Term 1', 1),
(5, 3, 74, 'B', 'Term 1', 1), (5, 4, 68, 'C', 'Term 1', 1),
(5, 5, 88, 'A', 'Term 1', 1), (5, 6, 71, 'B', 'Term 1', 1),
(6, 1, 45, 'F', 'Term 1', 1), (6, 2, 55, 'D', 'Term 1', 1),
(6, 3, 50, 'D', 'Term 1', 1), (6, 4, 48, 'F', 'Term 1', 1),
(6, 5, 60, 'C', 'Term 1', 1), (6, 6, 43, 'F', 'Term 1', 1),
(7, 1, 84, 'A', 'Term 1', 1), (7, 2, 79, 'B', 'Term 1', 1),
(7, 3, 88, 'A', 'Term 1', 1), (7, 4, 76, 'B', 'Term 1', 1),
(7, 5, 91, 'A', 'Term 1', 1), (7, 6, 83, 'A', 'Term 1', 1),
(8, 1, 69, 'C', 'Term 1', 1), (8, 2, 73, 'B', 'Term 1', 1),
(8, 3, 66, 'C', 'Term 1', 1), (8, 4, 71, 'B', 'Term 1', 1),
(8, 5, 75, 'B', 'Term 1', 1), (8, 6, 68, 'C', 'Term 1', 1);
