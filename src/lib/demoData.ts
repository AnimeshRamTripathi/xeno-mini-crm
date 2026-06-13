import fs from "fs";
import path from "path";

// Realistic Indian Names & Surnames
const firstNames = [
  "Aarav", "Ananya", "Rahul", "Priya", "Amit", "Neha", "Rohan", "Sneha", "Vikram", "Aditi",
  "Karan", "Kavya", "Arjun", "Riya", "Aditya", "Ishita", "Sanjay", "Tanvi", "Vijay", "Divya",
  "Rajesh", "Pooja", "Suresh", "Meera", "Anil", "Kiran", "Sunil", "Aisha", "Harish", "Swati"
];

const lastNames = [
  "Sharma", "Verma", "Gupta", "Sen", "Roy", "Nair", "Patel", "Reddy", "Rao", "Joshi",
  "Mehta", "Tripathi", "Singh", "Das", "Bose", "Choudhury", "Pillai", "Shetty", "Deshmukh", "Kulkarni"
];

const cities = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune"];
const genders = ["M", "F"];

// Categories, Products, and Prices mapping
const catalog = {
  Coffee: [
    { name: "Coffee Beans (250g)", price: 490 },
    { name: "Cold Brew Pack", price: 240 },
    { name: "Espresso Blend (500g)", price: 890 }
  ],
  Accessories: [
    { name: "French Press Maker", price: 1890 },
    { name: "Ceramic Coffee Mug", price: 450 }
  ],
  Subscription: [
    { name: "Monthly Blend Subscription", price: 1200 }
  ]
};

// Generates a random date between two dates
function randomDate(start: Date, end: Date): Date {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

// Format date to YYYY-MM-DD
function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

export function generateDemoDatasets() {
  const publicDir = path.join(process.cwd(), "public", "demo");
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  const customersPath = path.join(publicDir, "customers.csv");
  const ordersPath = path.join(publicDir, "orders.csv");

  // Avoid regenerating if files already exist
  if (fs.existsSync(customersPath) && fs.existsSync(ordersPath)) {
    console.log("Demo CSV files already exist in public/demo.");
    return { customersPath, ordersPath };
  }

  console.log("Generating 1,000 customers and 5,000 orders...");

  const customers: any[] = [];
  const customerIds: string[] = [];

  // 1. Generate 1,000 customers
  const customerRows = ["customerId,name,email,phone,city,gender,signupDate"];
  
  for (let i = 1; i <= 1000; i++) {
    const customerId = `CUST_${1000 + i}`;
    customerIds.push(customerId);

    const fName = firstNames[Math.floor(Math.random() * firstNames.length)];
    const lName = lastNames[Math.floor(Math.random() * lastNames.length)];
    const name = `${fName} ${lName}`;
    const email = `${fName.toLowerCase()}.${lName.toLowerCase()}.${i}@xenodemo.com`;
    
    // Random 10 digit phone
    const phone = `+91${Math.floor(6000000000 + Math.random() * 3999999999)}`;
    const city = cities[Math.floor(Math.random() * cities.length)];
    const gender = genders[Math.floor(Math.random() * genders.length)];
    
    // Signup date in last 2 years (Jan 2024 to Dec 2025)
    const signup = randomDate(new Date("2024-01-01"), new Date("2025-12-31"));
    
    customers.push({ customerId, signupDate: signup });
    customerRows.push(`${customerId},"${name}",${email},${phone},${city},${gender},${formatDate(signup)}`);
  }

  fs.writeFileSync(customersPath, customerRows.join("\n"));

  // 2. Generate 5,000 orders
  const orderRows = ["orderId,customerId,product,category,amount,purchaseDate"];
  const categoriesList = Object.keys(catalog) as (keyof typeof catalog)[];

  for (let i = 1; i <= 5000; i++) {
    const orderId = `ORD_${50000 + i}`;
    
    // Pick a random customer
    const customer = customers[Math.floor(Math.random() * customers.length)];
    const customerId = customer.customerId;

    // Pick a random product category
    const category = categoriesList[Math.floor(Math.random() * categoriesList.length)];
    const products = catalog[category];
    const productItem = products[Math.floor(Math.random() * products.length)];

    // Purchase date is after signupDate and up to June 2026
    const purchase = randomDate(customer.signupDate, new Date("2026-06-10"));

    orderRows.push(`${orderId},${customerId},"${productItem.name}",${category},${productItem.price},${formatDate(purchase)}`);
  }

  fs.writeFileSync(ordersPath, orderRows.join("\n"));
  console.log("Demo CSV files generated successfully!");

  return { customersPath, ordersPath };
}
