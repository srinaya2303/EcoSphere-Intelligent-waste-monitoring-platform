-- EcoTrack - Smart Waste Management System
-- Complete MySQL Schema (Fresh Setup)

CREATE DATABASE IF NOT EXISTS ecotrack;
USE ecotrack;

-- 1. Users Table (Supports RBAC: citizen, collector, admin + Eco-Points)
CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password VARCHAR(255) NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('citizen', 'collector', 'admin') NOT NULL DEFAULT 'citizen',
    eco_points INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Waste Categories Table
CREATE TABLE IF NOT EXISTS waste_categories (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    category_name VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(255) NULL,
    points_reward INT NOT NULL DEFAULT 10
);

-- Default Waste Categories
INSERT IGNORE INTO waste_categories (category_name, description, points_reward) VALUES
('Plastic', 'Recyclable plastics, bottles, packaging', 15),
('Organic', 'Food scraps, garden waste, compostable items', 10),
('E-Waste', 'Electronics, batteries, cables, appliances', 30),
('Metal', 'Aluminum cans, scrap metal, tins', 20),
('Paper', 'Cardboard, newspapers, office paper', 10),
('Hazardous', 'Chemicals, medical waste, paints', 35);

-- 3. Waste Reports Table (Includes Geolocation + Photo Upload)
CREATE TABLE IF NOT EXISTS waste_reports (
    report_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    category_id INT NOT NULL,
    description TEXT NOT NULL,
    address VARCHAR(255) NOT NULL,
    area VARCHAR(100) NULL,
    latitude DECIMAL(10, 7) NULL,
    longitude DECIMAL(10, 7) NULL,
    image_url VARCHAR(500) NULL,
    status ENUM('pending', 'assigned', 'collected', 'rejected') NOT NULL DEFAULT 'pending',
    reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES waste_categories(category_id)
);

-- 4. Complaints Table
CREATE TABLE IF NOT EXISTS complaints (
    complaint_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    complaint_text TEXT NOT NULL,
    address VARCHAR(255) NOT NULL,
    status ENUM('open', 'in_progress', 'resolved', 'rejected') NOT NULL DEFAULT 'open',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- 5. Pickup Schedules Table
CREATE TABLE IF NOT EXISTS pickup_schedules (
    pickup_id INT AUTO_INCREMENT PRIMARY KEY,
    report_id INT NOT NULL,
    collector_id INT NOT NULL,
    pickup_date DATE NOT NULL,
    status ENUM('scheduled', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (report_id) REFERENCES waste_reports(report_id) ON DELETE CASCADE,
    FOREIGN KEY (collector_id) REFERENCES users(user_id)
);

-- 6. Collection Records Table (Includes Verification Proof Photo)
CREATE TABLE IF NOT EXISTS collection_records (
    collection_id INT AUTO_INCREMENT PRIMARY KEY,
    pickup_id INT NOT NULL,
    quantity_kg DECIMAL(10, 2) NOT NULL,
    remarks TEXT NULL,
    proof_image_url VARCHAR(500) NULL,
    collected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (pickup_id) REFERENCES pickup_schedules(pickup_id) ON DELETE CASCADE
);

-- 7. In-App Notifications Table (Real-time via Socket.IO)
CREATE TABLE IF NOT EXISTS notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    type ENUM('info', 'success', 'warning', 'error') NOT NULL DEFAULT 'info',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- Optional Indexes for Analytics & Lookups
CREATE INDEX idx_reports_status ON waste_reports(status);
CREATE INDEX idx_reports_area ON waste_reports(area);
CREATE INDEX idx_reports_reported_at ON waste_reports(reported_at);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read);
