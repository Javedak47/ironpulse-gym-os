import { addDaysISO, todayISO } from './automation.js';

export function buildSeedData() {
  const today = todayISO();
  const mmdd = today.slice(5, 10);
  // Emit canonical fixed-precision UTC ISO strings matching Date.prototype.toISOString()
  // Subtract 5h30m from IST local clock time so seeded morning check-ins never sit in the future in UTC
  const utcFromIST = (dateStr, hhmm) => {
    const [hh, mm] = hhmm.split(':').map(Number);
    const d = new Date(`${dateStr}T00:00:00.000Z`);
    d.setUTCHours(hh - 5, mm - 30, 0, 0);
    return new Date(Math.min(d.getTime(), Date.now())).toISOString();
  };

  const gym = {
    name: 'IronPulse Fitness Studio',
    tagline: 'Taqat • Discipline • Smart Automation',
    phone: '9876543210',
    whatsapp: '919876543210',
    address: '2nd Floor, Ring Road Plaza, Sector 18',
    city: 'New Delhi',
    gstin: '07AABCI1234F1Z5',
    upiId: 'ironpulse@upi',
    upiPayeeName: 'IronPulse Fitness Studio',
    gstEnabled: true,
    gstRate: 18,
    openTime: '05:30',
    closeTime: '22:30',
    graceDays: 3,
    autoFreezeDays: 7,
    currency: 'INR',
    updatedAt: new Date().toISOString()
  };

  const plans = [
    { id: 'plan-mo', name: 'Monthly Strength', durationDays: 30, price: 2200, gstRate: 18, category: 'strength', perks: 'Weights + Cardio + Locker', active: true, createdAt: addDaysISO(today, -120) },
    { id: 'plan-qt', name: 'Quarterly Transformation', durationDays: 90, price: 5800, gstRate: 18, category: 'combo', perks: 'Gym + Group Classes + Diet Chart', active: true, createdAt: addDaysISO(today, -120) },
    { id: 'plan-hy', name: 'Half-Yearly Pro', durationDays: 180, price: 10500, gstRate: 18, category: 'combo', perks: 'All Access + Steam + 2 PT Sessions', active: true, createdAt: addDaysISO(today, -120) },
    { id: 'plan-yr', name: 'Annual Elite', durationDays: 365, price: 16999, gstRate: 18, category: 'combo', perks: 'All Access + Free Kit + Monthly BCA', active: true, createdAt: addDaysISO(today, -120) },
    { id: 'plan-pt', name: 'Personal Training (12 Sessions)', durationDays: 30, price: 8500, gstRate: 18, category: 'pt', perks: '1-on-1 Coach + Weekly Body Scan', active: true, createdAt: addDaysISO(today, -90) },
    { id: 'plan-st', name: 'Student Saver', durationDays: 30, price: 1500, gstRate: 18, category: 'student', perks: 'Morning/Afternoon Slot (6 AM–5 PM)', active: true, createdAt: addDaysISO(today, -90) }
  ];

  const trainers = [
    { id: 'tr-1', name: 'Arjun Rathore', phone: '9811223344', specialty: 'Strength & Hypertrophy', shift: '06:00 – 14:00', salary: 32000, commissionPct: 20, ptClients: 8, rating: 4.9, status: 'active', createdAt: addDaysISO(today, -200) },
    { id: 'tr-2', name: 'Meera Kulkarni', phone: '9822334455', specialty: 'Fat Loss & Mobility', shift: '07:00 – 15:00', salary: 28000, commissionPct: 18, ptClients: 6, rating: 4.8, status: 'active', createdAt: addDaysISO(today, -180) },
    { id: 'tr-3', name: 'Devansh Nair', phone: '9833445566', specialty: 'CrossFit & Conditioning', shift: '14:00 – 22:00', salary: 30000, commissionPct: 20, ptClients: 5, rating: 4.7, status: 'active', createdAt: addDaysISO(today, -150) },
    { id: 'tr-4', name: 'Simran Kaur', phone: '9844556677', specialty: 'Yoga & Zumba', shift: '06:30 – 12:30', salary: 24000, commissionPct: 15, ptClients: 3, rating: 4.9, status: 'active', createdAt: addDaysISO(today, -90) }
  ];

  const members = [
    {
      id: 'mem-1', code: 'IP-1001', name: 'Aarav Sharma', phone: '9810011223', email: 'aarav.sharma@example.com',
      gender: 'male', dob: `1996-${mmdd}`, goal: 'Muscle Gain', planId: 'plan-qt', planName: 'Quarterly Transformation',
      trainerId: 'tr-1', trainerName: 'Arjun Rathore', locker: 'L-12', startDate: addDaysISO(today, -65), expiryDate: addDaysISO(today, 25),
      feeAmount: 5800, paidAmount: 5800, dueAmount: 0, status: 'active', emergencyContact: '9810099887 (Papa)',
      medicalNotes: 'No injuries', lastCheckIn: utcFromIST(today, '07:12'), streak: 9, totalVisits: 48,
      createdAt: addDaysISO(today, -65), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-2', code: 'IP-1002', name: 'Priya Verma', phone: '9820022334', email: 'priya.verma@example.com',
      gender: 'female', dob: '1998-04-14', goal: 'Fat Loss', planId: 'plan-mo', planName: 'Monthly Strength',
      trainerId: 'tr-2', trainerName: 'Meera Kulkarni', locker: 'L-05', startDate: addDaysISO(today, -27), expiryDate: addDaysISO(today, 3),
      feeAmount: 2200, paidAmount: 2200, dueAmount: 0, status: 'expiring', emergencyContact: '9820088776',
      medicalNotes: 'Mild knee caution', lastCheckIn: utcFromIST(addDaysISO(today, -1), '08:05'), streak: 4, totalVisits: 22,
      createdAt: addDaysISO(today, -27), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-3', code: 'IP-1003', name: 'Rohan Malhotra', phone: '9830033445', email: 'rohan.m@example.com',
      gender: 'male', dob: '1994-11-09', goal: 'Strength', planId: 'plan-mo', planName: 'Monthly Strength',
      trainerId: 'tr-1', trainerName: 'Arjun Rathore', locker: 'L-18', startDate: addDaysISO(today, -39), expiryDate: addDaysISO(today, -9),
      feeAmount: 2200, paidAmount: 1000, dueAmount: 1200, status: 'overdue', emergencyContact: '9830077665',
      medicalNotes: 'None', lastCheckIn: utcFromIST(addDaysISO(today, -10), '19:15'), streak: 0, totalVisits: 17,
      createdAt: addDaysISO(today, -39), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-4', code: 'IP-1004', name: 'Neha Gupta', phone: '9840044556', email: 'neha.gupta@example.com',
      gender: 'female', dob: '1999-07-22', goal: 'Cardio & Toning', planId: 'plan-yr', planName: 'Annual Elite',
      trainerId: 'tr-4', trainerName: 'Simran Kaur', locker: 'L-02', startDate: addDaysISO(today, -110), expiryDate: addDaysISO(today, 255),
      feeAmount: 16999, paidAmount: 16999, dueAmount: 0, status: 'active', emergencyContact: '9840066554',
      medicalNotes: 'None', lastCheckIn: utcFromIST(today, '06:45'), streak: 14, totalVisits: 92,
      createdAt: addDaysISO(today, -110), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-5', code: 'IP-1005', name: 'Vikram Singh', phone: '9850055667', email: 'vikram.s@example.com',
      gender: 'male', dob: '1991-02-18', goal: 'Fat Loss', planId: 'plan-hy', planName: 'Half-Yearly Pro',
      trainerId: 'tr-3', trainerName: 'Devansh Nair', locker: 'L-22', startDate: addDaysISO(today, -45), expiryDate: addDaysISO(today, 135),
      feeAmount: 10500, paidAmount: 8500, dueAmount: 2000, status: 'active', emergencyContact: '9850011223',
      medicalNotes: 'Lower back warmup required', lastCheckIn: utcFromIST(addDaysISO(today, -7), '18:30'), streak: 0, totalVisits: 24,
      createdAt: addDaysISO(today, -45), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-6', code: 'IP-1006', name: 'Ananya Patel', phone: '9860066778', email: 'ananya.p@example.com',
      gender: 'female', dob: '2002-09-05', goal: 'Strength', planId: 'plan-st', planName: 'Student Saver',
      trainerId: 'tr-2', trainerName: 'Meera Kulkarni', locker: '', startDate: addDaysISO(today, -1), expiryDate: addDaysISO(today, 29),
      feeAmount: 1500, paidAmount: 1500, dueAmount: 0, status: 'active', emergencyContact: '9860099110',
      medicalNotes: 'None', lastCheckIn: utcFromIST(today, '07:38'), streak: 2, totalVisits: 2,
      createdAt: addDaysISO(today, -1), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-7', code: 'IP-1007', name: 'Kabir Mehta', phone: '9870077889', email: 'kabir.m@example.com',
      gender: 'male', dob: '1993-12-30', goal: 'Muscle Gain', planId: 'plan-pt', planName: 'Personal Training (12 Sessions)',
      trainerId: 'tr-1', trainerName: 'Arjun Rathore', locker: 'L-09', startDate: addDaysISO(today, -28), expiryDate: addDaysISO(today, 2),
      feeAmount: 8500, paidAmount: 8500, dueAmount: 0, status: 'expiring', emergencyContact: '9870022110',
      medicalNotes: 'None', lastCheckIn: utcFromIST(today, '06:20'), streak: 6, totalVisits: 21,
      createdAt: addDaysISO(today, -28), updatedAt: new Date().toISOString()
    },
    {
      id: 'mem-8', code: 'IP-1008', name: 'Sneha Joshi', phone: '9880088990', email: 'sneha.j@example.com',
      gender: 'female', dob: '1997-06-11', goal: 'Rehab & Mobility', planId: 'plan-qt', planName: 'Quarterly Transformation',
      trainerId: 'tr-4', trainerName: 'Simran Kaur', locker: '', startDate: addDaysISO(today, -50), expiryDate: addDaysISO(today, 40),
      feeAmount: 5800, paidAmount: 5800, dueAmount: 0, status: 'frozen', emergencyContact: '9880011220',
      medicalNotes: 'Frozen 10 days — out of town', lastCheckIn: utcFromIST(addDaysISO(today, -12), '09:10'), streak: 0, totalVisits: 31,
      createdAt: addDaysISO(today, -50), updatedAt: new Date().toISOString()
    }
  ];

  const attendance = [
    { id: 'att-1', memberId: 'mem-7', memberCode: 'IP-1007', memberName: 'Kabir Mehta', checkInAt: utcFromIST(today, '06:20'), checkOutAt: utcFromIST(today, '07:35'), dateKey: today, hour: 6, method: 'qr', gateResult: 'allowed', note: 'Morning PT' },
    { id: 'att-2', memberId: 'mem-4', memberCode: 'IP-1004', memberName: 'Neha Gupta', checkInAt: utcFromIST(today, '06:45'), checkOutAt: utcFromIST(today, '08:00'), dateKey: today, hour: 6, method: 'qr', gateResult: 'allowed', note: 'Yoga Batch' },
    { id: 'att-3', memberId: 'mem-1', memberCode: 'IP-1001', memberName: 'Aarav Sharma', checkInAt: utcFromIST(today, '07:12'), checkOutAt: '', dateKey: today, hour: 7, method: 'qr', gateResult: 'allowed', note: 'Push Day' },
    { id: 'att-4', memberId: 'mem-6', memberCode: 'IP-1006', memberName: 'Ananya Patel', checkInAt: utcFromIST(today, '07:38'), checkOutAt: '', dateKey: today, hour: 7, method: 'kiosk', gateResult: 'allowed', note: 'Day 2' },
    { id: 'att-5', memberId: 'mem-3', memberCode: 'IP-1003', memberName: 'Rohan Malhotra', checkInAt: utcFromIST(today, '07:50'), checkOutAt: '', dateKey: today, hour: 7, method: 'qr', gateResult: 'blocked_expired', note: 'Expired 9 din se — ₹1,200 baki' },
    { id: 'att-6', memberId: 'mem-2', memberCode: 'IP-1002', memberName: 'Priya Verma', checkInAt: utcFromIST(addDaysISO(today, -1), '08:05'), checkOutAt: utcFromIST(addDaysISO(today, -1), '09:15'), dateKey: addDaysISO(today, -1), hour: 8, method: 'qr', gateResult: 'allowed', note: '' },
    { id: 'att-7', memberId: 'mem-1', memberCode: 'IP-1001', memberName: 'Aarav Sharma', checkInAt: utcFromIST(addDaysISO(today, -1), '18:10'), checkOutAt: utcFromIST(addDaysISO(today, -1), '19:30'), dateKey: addDaysISO(today, -1), hour: 18, method: 'qr', gateResult: 'allowed', note: '' },
    { id: 'att-8', memberId: 'mem-4', memberCode: 'IP-1004', memberName: 'Neha Gupta', checkInAt: utcFromIST(addDaysISO(today, -2), '19:00'), checkOutAt: utcFromIST(addDaysISO(today, -2), '20:10'), dateKey: addDaysISO(today, -2), hour: 19, method: 'qr', gateResult: 'allowed', note: '' }
  ];

  const payments = [
    { id: 'pay-1', invoiceNo: 'IP-2026-101', memberId: 'mem-4', memberName: 'Neha Gupta', memberPhone: '9840044556', planId: 'plan-yr', planName: 'Annual Elite', baseAmount: 16999, discount: 0, gstRate: 18, gstAmount: 3060, totalAmount: 20059, method: 'upi', status: 'paid', paidDate: addDaysISO(today, -22), reference: 'UPI/4351908821', notes: 'Annual Renewal', createdAt: addDaysISO(today, -22) },
    { id: 'pay-2', invoiceNo: 'IP-2026-102', memberId: 'mem-5', memberName: 'Vikram Singh', memberPhone: '9850055667', planId: 'plan-hy', planName: 'Half-Yearly Pro', baseAmount: 8500, discount: 0, gstRate: 18, gstAmount: 1530, totalAmount: 10030, method: 'card', status: 'partial', paidDate: addDaysISO(today, -15), reference: 'POS-7741', notes: '₹2,000 balance pending', createdAt: addDaysISO(today, -15) },
    { id: 'pay-3', invoiceNo: 'IP-2026-103', memberId: 'mem-7', memberName: 'Kabir Mehta', memberPhone: '9870077889', planId: 'plan-pt', planName: 'Personal Training (12 Sessions)', baseAmount: 8500, discount: 500, gstRate: 18, gstAmount: 1440, totalAmount: 9440, method: 'upi', status: 'paid', paidDate: addDaysISO(today, -10), reference: 'UPI/4382210045', notes: 'Festival discount ₹500', createdAt: addDaysISO(today, -10) },
    { id: 'pay-4', invoiceNo: 'IP-2026-104', memberId: 'mem-1', memberName: 'Aarav Sharma', memberPhone: '9810011223', planId: 'plan-qt', planName: 'Quarterly Transformation', baseAmount: 5800, discount: 0, gstRate: 18, gstAmount: 1044, totalAmount: 6844, method: 'upi', status: 'paid', paidDate: addDaysISO(today, -5), reference: 'UPI/4399812031', notes: 'On-time renewal', createdAt: addDaysISO(today, -5) },
    { id: 'pay-5', invoiceNo: 'IP-2026-105', memberId: 'mem-6', memberName: 'Ananya Patel', memberPhone: '9860066778', planId: 'plan-st', planName: 'Student Saver', baseAmount: 1500, discount: 0, gstRate: 18, gstAmount: 270, totalAmount: 1770, method: 'cash', status: 'paid', paidDate: addDaysISO(today, -1), reference: 'CASH-105', notes: 'New joining', createdAt: addDaysISO(today, -1) },
    { id: 'pay-6', invoiceNo: 'IP-2026-098', memberId: 'mem-2', memberName: 'Priya Verma', memberPhone: '9820022334', planId: 'plan-qt', planName: 'Quarterly Transformation', baseAmount: 12000, discount: 0, gstRate: 18, gstAmount: 2160, totalAmount: 14160, method: 'upi', status: 'paid', paidDate: addDaysISO(today, -45), reference: 'UPI/4210045123', notes: 'Batch renewal', createdAt: addDaysISO(today, -45) },
    { id: 'pay-7', invoiceNo: 'IP-2026-091', memberId: 'mem-8', memberName: 'Sneha Joshi', memberPhone: '9880088990', planId: 'plan-yr', planName: 'Annual Elite', baseAmount: 16999, discount: 1000, gstRate: 18, gstAmount: 2880, totalAmount: 18879, method: 'bank', status: 'paid', paidDate: addDaysISO(today, -75), reference: 'NEFT-91882', notes: 'Corporate discount', createdAt: addDaysISO(today, -75) },
    { id: 'pay-8', invoiceNo: 'IP-2026-084', memberId: 'mem-1', memberName: 'Aarav Sharma', memberPhone: '9810011223', planId: 'plan-hy', planName: 'Half-Yearly Pro', baseAmount: 10500, discount: 500, gstRate: 18, gstAmount: 1800, totalAmount: 11800, method: 'card', status: 'paid', paidDate: addDaysISO(today, -105), reference: 'POS-4412', notes: 'Early bird', createdAt: addDaysISO(today, -105) },
    { id: 'pay-9', invoiceNo: 'IP-2026-079', memberId: 'mem-3', memberName: 'Rohan Malhotra', memberPhone: '9830033445', planId: 'plan-qt', planName: 'Quarterly Transformation', baseAmount: 5800, discount: 0, gstRate: 18, gstAmount: 1044, totalAmount: 6844, method: 'upi', status: 'paid', paidDate: addDaysISO(today, -135), reference: 'UPI/4099123456', notes: 'Q3 plan', createdAt: addDaysISO(today, -135) }
  ];

  const expenses = [
    { id: 'exp-1', title: 'Gym Space Rent (Dec)', category: 'rent', amount: 45000, date: addDaysISO(today, -18), method: 'bank', vendor: 'Plaza Properties', notes: 'Monthly lease', createdAt: addDaysISO(today, -18) },
    { id: 'exp-2', title: 'Electricity & AC Bill', category: 'electricity', amount: 14200, date: addDaysISO(today, -10), method: 'upi', vendor: 'BSES Power', notes: 'Commercial meter', createdAt: addDaysISO(today, -10) },
    { id: 'exp-3', title: 'Treadmill Belt Servicing', category: 'equipment', amount: 3500, date: addDaysISO(today, -4), method: 'cash', vendor: 'FitTech Care', notes: 'Bay #2 lubrication', createdAt: addDaysISO(today, -4) },
    { id: 'exp-4', title: 'Gym Space Rent (Nov)', category: 'rent', amount: 45000, date: addDaysISO(today, -48), method: 'bank', vendor: 'Plaza Properties', notes: 'Monthly lease', createdAt: addDaysISO(today, -48) },
    { id: 'exp-5', title: 'Instagram Lead Ads', category: 'marketing', amount: 8500, date: addDaysISO(today, -78), method: 'card', vendor: 'Meta Ads', notes: 'Festive campaign', createdAt: addDaysISO(today, -78) },
    { id: 'exp-6', title: 'Supplement Restock Lot', category: 'supplements', amount: 22000, date: addDaysISO(today, -108), method: 'bank', vendor: 'NutriSupply Delhi', notes: 'Wholesale whey + creatine', createdAt: addDaysISO(today, -108) }
  ];

  const leads = [
    { id: 'lead-1', name: 'Karan Kapoor', phone: '9911002233', source: 'instagram', interest: 'Weight Loss + Cardio', trialDate: today, followUpDate: today, stage: 'trial_booked', notes: 'Evening 7 PM trial visit', createdAt: addDaysISO(today, -1) },
    { id: 'lead-2', name: 'Ritika Deshmukh', phone: '9922003344', source: 'walk-in', interest: 'Yoga + Toning', trialDate: addDaysISO(today, -1), followUpDate: today, stage: 'followed_up', notes: 'Quarterly plan rate pucha', createdAt: addDaysISO(today, -3) },
    { id: 'lead-3', name: 'Siddharth Rao', phone: '9933004455', source: 'referral', interest: 'Personal Training', trialDate: addDaysISO(today, 1), followUpDate: addDaysISO(today, 1), stage: 'new', notes: 'Aarav ne refer kiya', createdAt: today }
  ];

  const classes = [
    { id: 'cls-1', name: 'Power Yoga Flow', trainerName: 'Simran Kaur', daySchedule: 'Mon • Wed • Fri', timeSlot: '06:30 – 07:30 AM', room: 'Studio A', capacity: 18, bookedCount: 14, status: 'open', createdAt: addDaysISO(today, -60) },
    { id: 'cls-2', name: 'Bollywood Zumba Cardio', trainerName: 'Simran Kaur', daySchedule: 'Tue • Thu • Sat', timeSlot: '07:00 – 08:00 AM', room: 'Studio A', capacity: 22, bookedCount: 22, status: 'full', createdAt: addDaysISO(today, -60) },
    { id: 'cls-3', name: 'CrossFit WOD Blast', trainerName: 'Devansh Nair', daySchedule: 'Mon – Fri', timeSlot: '06:30 – 07:30 PM', room: 'Turf Zone', capacity: 16, bookedCount: 11, status: 'open', createdAt: addDaysISO(today, -45) },
    { id: 'cls-4', name: 'HIIT Fat Burn Express', trainerName: 'Meera Kulkarni', daySchedule: 'Tue • Thu • Sat', timeSlot: '07:30 – 08:15 PM', room: 'Cardio Floor', capacity: 15, bookedCount: 9, status: 'open', createdAt: addDaysISO(today, -45) }
  ];

  const equipment = [
    { id: 'eq-1', name: 'Commercial Treadmill Pro #1', zone: 'Cardio Deck', quantity: 4, condition: 'good', lastServiceDate: addDaysISO(today, -30), nextServiceDate: addDaysISO(today, 30), vendor: 'FitTech Care', notes: 'Running smooth', createdAt: addDaysISO(today, -200) },
    { id: 'eq-2', name: 'Dual Cable Crossover', zone: 'Strength Bay', quantity: 2, condition: 'needs_service', lastServiceDate: addDaysISO(today, -85), nextServiceDate: addDaysISO(today, 2), vendor: 'IronWorks India', notes: 'Left pulley cable thoda loose hai', createdAt: addDaysISO(today, -200) },
    { id: 'eq-3', name: 'Olympic Squat Racks', zone: 'Free Weights', quantity: 3, condition: 'good', lastServiceDate: addDaysISO(today, -60), nextServiceDate: addDaysISO(today, 60), vendor: 'IronWorks India', notes: 'J-cups checked', createdAt: addDaysISO(today, -200) },
    { id: 'eq-4', name: 'Spin Bike #3', zone: 'Studio B', quantity: 1, condition: 'out_of_order', lastServiceDate: addDaysISO(today, -120), nextServiceDate: addDaysISO(today, -3), vendor: 'FitTech Care', notes: 'Resistance knob replacement order kiya', createdAt: addDaysISO(today, -180) }
  ];

  const products = [
    { id: 'prod-1', name: 'Whey Isolate Gold 2kg', category: 'protein', price: 5499, costPrice: 4300, stock: 7, minStock: 3, unit: 'tub', soldCount: 18, createdAt: addDaysISO(today, -60) },
    { id: 'prod-2', name: 'Creatine Monohydrate 250g', category: 'creatine', price: 899, costPrice: 620, stock: 2, minStock: 4, unit: 'jar', soldCount: 31, createdAt: addDaysISO(today, -60) },
    { id: 'prod-3', name: 'Pre-Workout Surge (30 Serv)', category: 'preworkout', price: 1499, costPrice: 1050, stock: 5, minStock: 3, unit: 'tub', soldCount: 12, createdAt: addDaysISO(today, -45) },
    { id: 'prod-4', name: 'BCAA Electrolyte (Orange)', category: 'bcaa', price: 1199, costPrice: 820, stock: 2, minStock: 3, unit: 'tub', soldCount: 9, createdAt: addDaysISO(today, -45) },
    { id: 'prod-5', name: 'IronPulse Shaker 700ml', category: 'gear', price: 349, costPrice: 170, stock: 16, minStock: 5, unit: 'pcs', soldCount: 44, createdAt: addDaysISO(today, -90) }
  ];

  const workouts = [
    {
      id: 'wo-1', name: 'Push / Pull / Legs (6-Day)', goal: 'Muscle Gain', level: 'intermediate', daysPerWeek: 6, assignedTo: 'Aarav Sharma, Kabir Mehta',
      scheduleText: 'Mon (Push): Bench Press 4x8, Overhead Press 3x10, Incline DB 3x12, Lateral Raise 4x15, Tricep Rope 3x12\nTue (Pull): Deadlift 3x5, Lat Pulldown 4x10, Seated Row 3x12, Face Pulls 3x15, Barbell Curl 3x10\nWed (Legs): Squat 4x8, Romanian DL 3x10, Leg Press 3x12, Leg Curl 3x12, Calf Raise 4x15\nThu–Sat: Repeat with progressive overload',
      createdAt: addDaysISO(today, -40)
    },
    {
      id: 'wo-2', name: 'Fat Loss Strength + HIIT', goal: 'Fat Loss', level: 'beginner', daysPerWeek: 5, assignedTo: 'Priya Verma, Vikram Singh',
      scheduleText: 'Mon: Full Body Circuit (3 rounds) + 15m Treadmill Incline\nTue: Core + 20m HIIT Intervals (30s fast / 60s walk)\nWed: Lower Body Strength + Glutes\nThu: Upper Body + Battle Ropes\nFri: Active Mobility + 10k Steps Target',
      createdAt: addDaysISO(today, -30)
    }
  ];

  const diets = [
    {
      id: 'diet-1', name: 'Indian Veg High-Protein (Gain)', type: 'veg', goal: 'Muscle Gain', calories: 2550, proteinG: 135, carbsG: 310, fatsG: 75, assignedTo: 'Aarav Sharma',
      mealsText: 'Breakfast: 80g Oats + 1 Scoop Whey + Banana + 10 Almonds\nMid-Morning: Paneer Bhurji (100g) + 2 Multigrain Roti\nLunch: 1.5 Cup Dal/Rajma + 200g Cooked Rice + Curd + Salad\nPre-Workout: Black Coffee + 1 Banana + Peanut Butter Toast\nPost-Workout: 1 Scoop Whey Protein\nDinner: 100g Soya Chunks / Paneer Tikka + 2 Roti + Green Sabzi',
      createdAt: addDaysISO(today, -35)
    },
    {
      id: 'diet-2', name: 'Indian Non-Veg Lean Cut', type: 'non_veg', goal: 'Fat Loss', calories: 1800, proteinG: 145, carbsG: 165, fatsG: 52, assignedTo: 'Vikram Singh, Priya Verma',
      mealsText: 'Breakfast: 4 Egg Whites + 1 Whole Egg Omelette + 2 Brown Toast\nMid-Morning: Moong Sprouts Chaat + Green Tea\nLunch: 150g Grilled Chicken Breast + 1 Cup Rice + Cucumber Raita\nEvening: Roasted Makhana (30g) + Black Coffee\nDinner: 150g Fish/Chicken Curry (low oil) + Stir-fry Veggies',
      createdAt: addDaysISO(today, -28)
    }
  ];

  const progress = [
    { id: 'prg-1', memberId: 'mem-1', memberName: 'Aarav Sharma', date: addDaysISO(today, -30), weightKg: 71.2, heightCm: 176, bodyFatPct: 16.5, chestIn: 39.0, waistIn: 32.0, armsIn: 14.5, bmi: 23.0, notes: 'Baseline scan', createdAt: addDaysISO(today, -30) },
    { id: 'prg-2', memberId: 'mem-1', memberName: 'Aarav Sharma', date: addDaysISO(today, -2), weightKg: 73.1, heightCm: 176, bodyFatPct: 15.8, chestIn: 40.2, waistIn: 31.8, armsIn: 15.0, bmi: 23.6, notes: 'Lean gain track par hai!', createdAt: addDaysISO(today, -2) },
    { id: 'prg-3', memberId: 'mem-2', memberName: 'Priya Verma', date: addDaysISO(today, -20), weightKg: 66.5, heightCm: 162, bodyFatPct: 28.0, chestIn: 35.0, waistIn: 31.5, armsIn: 11.8, bmi: 25.3, notes: 'Start of cut', createdAt: addDaysISO(today, -20) },
    { id: 'prg-4', memberId: 'mem-2', memberName: 'Priya Verma', date: addDaysISO(today, -1), weightKg: 64.1, heightCm: 162, bodyFatPct: 26.2, chestIn: 34.5, waistIn: 29.8, armsIn: 11.6, bmi: 24.4, notes: 'Waist 1.7 inch down!', createdAt: addDaysISO(today, -1) }
  ];

  const automations = [
    { id: 'auto-1', name: 'Expiry se 5 din pehle WhatsApp', triggerType: 'expiry_before', daysThreshold: 5, channel: 'whatsapp', enabled: true, template: 'Namaste {{name}} ji! Aapka {{gym}} {{plan}} plan {{expiry}} ko expire ho raha hai ({{days}} din baki). Seamless entry ke liye ₹{{amount}} / renewal aaj hi complete karein. Thank you!', runCount: 14, lastRunAt: utcFromIST(addDaysISO(today, -1), '09:00'), createdAt: addDaysISO(today, -90) },
    { id: 'auto-2', name: 'Overdue Fees & Auto-Freeze (7+ din)', triggerType: 'overdue_after', daysThreshold: 7, channel: 'freeze', enabled: true, template: 'Hi {{name}}, aapka {{plan}} {{days}} din se overdue hai ({{amount}} baki). Gate access pause kar diya gaya hai. Turant activate karne ke liye UPI/Reception par renew karein — {{gym}}.', runCount: 6, lastRunAt: utcFromIST(addDaysISO(today, -1), '09:05'), createdAt: addDaysISO(today, -90) },
    { id: 'auto-3', name: 'Absent Member Win-Back (5+ din)', triggerType: 'inactive_days', daysThreshold: 5, channel: 'whatsapp', enabled: true, template: 'Hey {{name}}! {{days}} din se {{gym}} mein check-in nahi hua — sab theek hai? Aaj wapas momentum banate hain, aapka coach wait kar raha hai!', runCount: 9, lastRunAt: utcFromIST(addDaysISO(today, -2), '18:00'), createdAt: addDaysISO(today, -70) },
    { id: 'auto-4', name: 'Birthday Wish + ₹500 PT Offer', triggerType: 'birthday', daysThreshold: 0, channel: 'whatsapp', enabled: true, template: 'Happy Birthday {{name}}! {{gym}} parivar ki taraf se dher saari shubhkamnayein. Aaj ka gift: Personal Training par ₹500 flat discount!', runCount: 4, lastRunAt: utcFromIST(addDaysISO(today, -5), '08:00'), createdAt: addDaysISO(today, -70) },
    { id: 'auto-5', name: 'Naya Member Welcome Kit', triggerType: 'welcome', daysThreshold: 2, channel: 'whatsapp', enabled: true, template: 'Welcome to {{gym}}, {{name}}! Aapka Digital Member ID: {{code}} ({{plan}}, valid till {{expiry}}). Apna Diet & Workout chart trainer se collect karein. Let’s crush it!', runCount: 18, lastRunAt: utcFromIST(addDaysISO(today, -1), '08:15'), createdAt: addDaysISO(today, -60) },
    { id: 'auto-6', name: 'Trial Lead Follow-Up', triggerType: 'lead_followup', daysThreshold: 0, channel: 'whatsapp', enabled: true, template: 'Namaste {{name}} ji! {{gym}} mein {{plan}} ke baare mein aapne inquiry ki thi. Aaj ya kal free trial session book kar dein?', runCount: 11, lastRunAt: utcFromIST(addDaysISO(today, -1), '11:00'), createdAt: addDaysISO(today, -50) },
    { id: 'auto-7', name: 'Low Supplement Stock Alert', triggerType: 'low_stock', daysThreshold: 3, channel: 'app', enabled: true, template: 'STOCK ALERT: {{item}} sirf {{days}} units bacha hai (MRP {{amount}}). Supplier se reorder karein.', runCount: 5, lastRunAt: utcFromIST(addDaysISO(today, -2), '10:00'), createdAt: addDaysISO(today, -45) },
    { id: 'auto-8', name: 'Equipment Service Reminder', triggerType: 'equipment_service', daysThreshold: 5, channel: 'app', enabled: true, template: 'MAINTENANCE ALERT: {{item}} ka service due hai ({{days}} din). Vendor: {{plan}} ko call karein.', runCount: 3, lastRunAt: utcFromIST(addDaysISO(today, -3), '10:30'), createdAt: addDaysISO(today, -45) }
  ];

  const automationLogs = [
    { id: 'log-1', ruleId: 'auto-1', ruleName: 'Expiry se 5 din pehle WhatsApp', targetType: 'member', targetId: 'mem-2', targetName: 'Priya Verma', phone: '9820022334', channel: 'whatsapp', message: 'Namaste Priya Verma ji! Aapka IronPulse Fitness Studio Monthly Strength plan 3 din mein expire ho raha hai. Renewal aaj hi complete karein!', status: 'queued', triggeredAt: utcFromIST(today, '07:00'), sentAt: '' },
    { id: 'log-2', ruleId: 'auto-4', ruleName: 'Birthday Wish + ₹500 PT Offer', targetType: 'member', targetId: 'mem-1', targetName: 'Aarav Sharma', phone: '9810011223', channel: 'whatsapp', message: 'Happy Birthday Aarav Sharma! IronPulse Fitness Studio parivar ki taraf se dher saari shubhkamnayein. Aaj ka gift: Personal Training par ₹500 flat discount!', status: 'queued', triggeredAt: utcFromIST(today, '07:05'), sentAt: '' },
    { id: 'log-3', ruleId: 'auto-6', ruleName: 'Trial Lead Follow-Up', targetType: 'lead', targetId: 'lead-1', targetName: 'Karan Kapoor', phone: '9911002233', channel: 'whatsapp', message: 'Namaste Karan Kapoor ji! IronPulse Fitness Studio mein Weight Loss + Cardio ke baare mein aapne inquiry ki thi. Aaj evening 7 PM trial confirm karein!', status: 'queued', triggeredAt: utcFromIST(today, '06:50'), sentAt: '' }
  ];

  return {
    gym,
    plans,
    trainers,
    members,
    attendance,
    payments,
    expenses,
    leads,
    classes,
    equipment,
    products,
    workouts,
    diets,
    progress,
    automations,
    automationLogs
  };
}
