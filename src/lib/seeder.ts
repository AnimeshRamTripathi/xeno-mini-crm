import { PrismaClient } from "@prisma/client";

const locations = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune", "Kolkata", "Chennai"];
const categories = ["Coffee", "Apparel", "Beauty", "Activewear"];

const shopperTemplates = [
  { name: "Aarav Mehta", email: "aarav.mehta@gmail.com", phone: "+919876543210", category: "Coffee", gender: "M", location: "Mumbai" },
  { name: "Ananya Sharma", email: "ananya.sharma@yahoo.com", phone: "+918765432109", category: "Coffee", gender: "F", location: "Delhi" },
  { name: "Vihaan Patel", email: "vihaan.patel@gmail.com", phone: "+917654321098", category: "Coffee", gender: "M", location: "Bangalore" },
  { name: "Diya Iyer", email: "diya.iyer@outlook.com", phone: "+916543210987", category: "Coffee", gender: "F", location: "Chennai" },
  { name: "Kabir Sen", email: "kabir.sen@gmail.com", phone: "+919812345678", category: "Coffee", gender: "M", location: "Kolkata" },
  { name: "Isha Nair", email: "isha.nair@gmail.com", phone: "+919898765432", category: "Coffee", gender: "F", location: "Pune" },
  { name: "Rohan Rao", email: "rohan.rao@hotmail.com", phone: "+918123456789", category: "Coffee", gender: "M", location: "Hyderabad" },
  { name: "Meera Joshi", email: "meera.joshi@gmail.com", phone: "+917894561230", category: "Coffee", gender: "F", location: "Mumbai" },

  { name: "Priya Kapoor", email: "priya.kapoor@gmail.com", phone: "+919999888877", category: "Apparel", gender: "F", location: "Mumbai" },
  { name: "Aditya Verma", email: "aditya.verma@gmail.com", phone: "+918888777766", category: "Apparel", gender: "M", location: "Delhi" },
  { name: "Sai Krishna", email: "sai.krishna@gmail.com", phone: "+917777666655", category: "Apparel", gender: "M", location: "Hyderabad" },
  { name: "Shruti Hegde", email: "shruti.hegde@yahoo.com", phone: "+916666555544", category: "Apparel", gender: "F", location: "Bangalore" },
  { name: "Vikram Malhotra", email: "vikram.m@outlook.com", phone: "+919555444333", category: "Apparel", gender: "M", location: "Pune" },
  { name: "Tara Deshmukh", email: "tara.deshmukh@gmail.com", phone: "+918444333222", category: "Apparel", gender: "F", location: "Mumbai" },
  { name: "Dev Mukherjee", email: "dev.m@gmail.com", phone: "+917333222111", category: "Apparel", gender: "M", location: "Kolkata" },
  { name: "Riya Pillai", email: "riya.pillai@gmail.com", phone: "+919222111000", category: "Apparel", gender: "F", location: "Chennai" },

  { name: "Kiara Advani", email: "kiara.a@gmail.com", phone: "+919871234567", category: "Beauty", gender: "F", location: "Mumbai" },
  { name: "Nisha Singhania", email: "nisha.s@yahoo.com", phone: "+919862345678", category: "Beauty", gender: "F", location: "Delhi" },
  { name: "Arya Bhatt", email: "arya.bhatt@gmail.com", phone: "+919853456789", category: "Beauty", gender: "F", location: "Bangalore" },
  { name: "Pooja Reddy", email: "pooja.r@outlook.com", phone: "+919844567890", category: "Beauty", gender: "F", location: "Hyderabad" },
  { name: "Karan Johar", email: "karan.j@gmail.com", phone: "+919835678901", category: "Beauty", gender: "M", location: "Mumbai" },
  { name: "Sanya Gupta", email: "sanya.g@gmail.com", phone: "+919826789012", category: "Beauty", gender: "F", location: "Pune" },

  { name: "Arjun Ranatunga", email: "arjun.r@gmail.com", phone: "+919111222333", category: "Activewear", gender: "M", location: "Bangalore" },
  { name: "Rahul Dravid", email: "rahul.d@wall.com", phone: "+919222333444", category: "Activewear", gender: "M", location: "Bangalore" },
  { name: "Sania Mirza", email: "sania.m@tennis.com", phone: "+919333444555", category: "Activewear", gender: "F", location: "Hyderabad" },
  { name: "Shikhar Dhawan", email: "shikhar.d@gmail.com", phone: "+919444555666", category: "Activewear", gender: "M", location: "Delhi" },
  { name: "Mary Kom", email: "mary.k@boxing.com", phone: "+919555666777", category: "Activewear", gender: "F", location: "Kolkata" },
  { name: "Milind Soman", email: "milind.s@gmail.com", phone: "+919666777888", category: "Activewear", gender: "M", location: "Mumbai" }
];

const namesM = ["Aditya", "Amit", "Alok", "Gaurav", "Harish", "Deepak", "Manish", "Nikhil", "Pranav", "Rajesh", "Sandeep", "Vijay", "Yash", "Sameer", "Sameet"];
const namesF = ["Neha", "Pooja", "Preeti", "Komal", "Divya", "Sonali", "Tanvi", "Swati", "Rashmi", "Shreya", "Kriti", "Anjali", "Jyoti", "Meenal", "Prerna"];
const lastNames = ["Kumar", "Sharma", "Singh", "Patel", "Mehta", "Joshi", "Das", "Reddy", "Nair", "Iyer", "Choudhury", "Gupta", "Sen", "Bose", "Verma"];

function generateRandomCustomers(count: number) {
  const list = [...shopperTemplates];
  for (let i = 0; i < count; i++) {
    const gender = Math.random() > 0.5 ? "M" : "F";
    const nameList = gender === "M" ? namesM : namesF;
    const first = nameList[Math.floor(Math.random() * nameList.length)];
    const last = lastNames[Math.floor(Math.random() * lastNames.length)];
    const name = `${first} ${last}`;
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${Math.floor(Math.random() * 900) + 100}@gmail.com`;
    const phone = `+919${Math.floor(100000000 + Math.random() * 900000000)}`;
    const category = categories[Math.floor(Math.random() * categories.length)];
    const location = locations[Math.floor(Math.random() * locations.length)];
    
    if (!list.some(c => c.email === email || c.phone === phone)) {
      list.push({ name, email, phone, category, gender, location });
    }
  }
  return list;
}

const products: Record<string, { name: string; price: number }[]> = {
  Coffee: [
    { name: "Espresso Single", price: 120 },
    { name: "Cappuccino Double", price: 210 },
    { name: "Vanilla Cold Brew", price: 240 },
    { name: "Avocado Sourdough Toast", price: 380 },
    { name: "Nutella Croissant", price: 180 },
    { name: "Flat White", price: 220 },
    { name: "Roasted Coffee Beans Bag (250g)", price: 490 },
    { name: "Blueberry Muffin", price: 160 }
  ],
  Apparel: [
    { name: "Slim Fit Denim Jacket", price: 3499 },
    { name: "Classic Linen Shirt", price: 1899 },
    { name: "Cotton Graphic T-Shirt", price: 799 },
    { name: "Tailored Chinos", price: 2199 },
    { name: "Floral Summer Dress", price: 2799 },
    { name: "Silk Scarf Indigo", price: 1299 },
    { name: "Woolen Cable-Knit Beanie", price: 699 }
  ],
  Beauty: [
    { name: "Hyaluronic Acid Serum", price: 899 },
    { name: "Gentle Foaming Cleanser", price: 490 },
    { name: "Activated Charcoal Face Mask", price: 650 },
    { name: "Vitamin C Glow Cream", price: 1199 },
    { name: "Matte Liquid Lipstick Velvet Cherry", price: 799 },
    { name: "Organic Rosewater Toner", price: 350 },
    { name: "Hydrating Coconut Body Butter", price: 950 }
  ],
  Activewear: [
    { name: "Vapor-Dry Running Shorts", price: 1499 },
    { name: "High-Support Sports Bra", price: 1299 },
    { name: "Premium Eco Yoga Mat", price: 2499 },
    { name: "Ultra-Soft Fleece Hoodie", price: 2999 },
    { name: "Compression Athletic Tights", price: 1899 },
    { name: "Cushioned Crew Socks (3-pack)", price: 599 }
  ]
};

export async function seedDatabase(prisma: PrismaClient) {
  console.log("Cleaning database...");
  await prisma.simulatorLog.deleteMany();
  await prisma.communicationLog.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.segment.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();

  console.log("Generating customers...");
  const rawCustomers = generateRandomCustomers(35); // total ~60
  let custIndex = 1;

  for (const rc of rawCustomers) {
    const age = Math.floor(Math.random() * 45) + 18;
    const metadata = JSON.stringify({
      location: rc.location,
      gender: rc.gender,
      preferredCategory: rc.category,
      age: age
    });

    const customerId = `CUST_SEED_${1000 + custIndex++}`;

    const customer = await prisma.customer.create({
      data: {
        customerId,
        name: rc.name,
        email: rc.email,
        phone: rc.phone,
        city: rc.location,
        gender: rc.gender,
        signupDate: new Date(),
        preferredCategory: rc.category,
        metadata: metadata
      }
    });

    const orderChance = Math.random();
    let orderCount = 0;
    if (orderChance > 0.85) {
      orderCount = 0;
    } else if (orderChance > 0.4) {
      orderCount = Math.floor(Math.random() * 2) + 1;
    } else {
      orderCount = Math.floor(Math.random() * 3) + 3;
    }

    for (let o = 0; o < orderCount; o++) {
      const isPreferred = Math.random() > 0.2;
      const orderCat = isPreferred ? rc.category : categories[Math.floor(Math.random() * categories.length)];
      const catProducts = products[orderCat];
      
      const itemCount = Math.floor(Math.random() * 3) + 1;
      let totalAmount = 0;
      let lastProduct = "";
      
      for (let i = 0; i < itemCount; i++) {
        const prod = catProducts[Math.floor(Math.random() * catProducts.length)];
        lastProduct = prod.name;
        totalAmount += prod.price;
      }

      const daysAgo = Math.floor(Math.random() * 90);
      const orderDate = new Date();
      orderDate.setDate(orderDate.getDate() - daysAgo);

      await prisma.order.create({
        data: {
          orderId: `ORD_SEED_${Math.floor(100000 + Math.random() * 900000)}`,
          customerId: customer.customerId,
          amount: totalAmount,
          product: lastProduct || "Item",
          category: orderCat,
          purchaseDate: orderDate
        }
      });
    }
  }

  console.log("Generating segments...");
  const segment1 = await prisma.segment.create({
    data: {
      name: "VIP Coffee Drinkers",
      description: "Coffee category lovers who have placed 3 or more orders.",
      query: JSON.stringify({
        preferredCategory: "Coffee",
        minOrders: 3
      })
    }
  });

  const segment2 = await prisma.segment.create({
    data: {
      name: "High Value Fashion Shoppers",
      description: "Apparel shoppers who have spent a total of ₹5,000 or more.",
      query: JSON.stringify({
        preferredCategory: "Apparel",
        minTotalSpend: 5000
      })
    }
  });

  // Seed default campaigns so they are always available and do not result in 404s on Vercel cold restarts
  console.log("Generating default campaigns...");
  await prisma.campaign.create({
    data: {
      id: "campaign-seed-coffee-vip",
      name: "AI Campaign: 60% voucher (14 Jun)",
      segmentId: segment1.id,
      channel: "whatsapp",
      messageTemplate: "[VIP Exclusive] Dear {{name}}, as a valued VIP customer, you get early access to our new {{last_item}} drop. Visit us in {{location}} today!",
      status: "draft"
    }
  });

  await prisma.campaign.create({
    data: {
      id: "campaign-seed-fashion-high",
      name: "AI Campaign: 20% discount (14 Jun)",
      segmentId: segment2.id,
      channel: "whatsapp",
      messageTemplate: "Hi {{name}}, get 20% off our new Apparel collection! Only at {{location}}!",
      status: "draft"
    }
  });

  await prisma.simulatorLog.create({
    data: {
      level: "success",
      message: "Database seeded successfully",
      meta: JSON.stringify({ customers: rawCustomers.length, segments: 2 })
    }
  });

  return {
    customers: rawCustomers.length,
    segments: 2
  };
}
