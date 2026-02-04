import axios from 'axios';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const API_URL = 'http://localhost:3000/api';
// Use your actual token here
const TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEsImlhdCI6MTc2OTIzMDI1MSwiZXhwIjoxNzY5MjMzODUxfQ.CdxK_COvYe_oNN_bU9y10RASmPUSRRd1fd4m8298OEA';

async function stressTest() {
  try {
    // 1. Automatically find the first available series to target
    const series = await prisma.series.findFirst({
      select: { id: true, title: true },
    });

    if (!series) {
      console.error(
        '❌ Error: No series found in Database. Create at least one series first.'
      );
      return;
    }

    console.log(
      `--- Starting Heavy Stress Test for Series: "${series.title}" ---`
    );
    console.log(`--- Target ID: ${series.id} ---`);

    // 2. Prepare 50 concurrent requests
    const requests = Array.from({ length: 50 }).map((_, i) => {
      return axios
        .post(
          `${API_URL}/videos`,
          {
            title: `Spam Video ${i}`,
            seriesId: series.id, // Using real ID from DB
            url: `http://test.com{i}.mp4`,
            description: 'Stress test automated payload',
          },
          {
            headers: {
              Authorization: `Bearer ${TOKEN}`,
              'Content-Type': 'application/json',
            },
          }
        )
        .then((res) => res.status)
        .catch((err) => {
          // Log specific error if needed: console.log(err.response?.data);
          return err.response?.status || 500;
        });
    });

    // 3. Execute all at once
    const results = await Promise.all(requests);

    const success = results.filter((r) => r === 201).length;
    const rateLimited = results.filter((r) => r === 429).length;
    const serverBlocked = results.filter((r) => r === 400 || r === 500).length;

    console.log('\n--- Test Results ---');
    console.log(`✅ Success (Created): ${success}`);
    console.log(`🕒 Rate Limited (429): ${rateLimited}`);
    console.log(`🚫 Logic Blocked (Error): ${serverBlocked}`);

    if (success > 1) {
      console.error('⚠️ RACE CONDITION DETECTED: More than one video created!');
    } else if (success === 1) {
      console.log('💎 ATOMICITY VERIFIED: Only one video was allowed.');
    }
  } catch (error) {
    console.error('Critical test failure:', error);
  } finally {
    await prisma.$disconnect();
  }
}

stressTest();
