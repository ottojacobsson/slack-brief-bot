const express = require('express');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.post('/brief', async (req, res) => {
  try {
    const { text, user_id, channel_id } = req.body;
    
    if (!text || text.trim() === '') {
      return res.status(200).json({
        response_type: 'ephemeral',
        text: 'Please provide a name. Usage: `/brief [person or company name]`'
      });
    }

    const query = text.trim();

    res.status(200).json({
      response_type: 'ephemeral',
      text: `🔍 Researching *${query}*... I'll post the brief to #businessleads shortly.`
    });

    processBrief(query, process.env.ANTHROPIC_API_KEY, process.env.SLACK_BOT_TOKEN);

  } catch (error) {
    console.error('Error:', error);
    return res.status(200).json({
      response_type: 'ephemeral',
      text: '❌ Something went wrong. Please try again.'
    });
  }
});

async function processBrief(query, anthropicKey, slackToken) {
  try {
    console.log('Starting brief for:', query);
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55000);
    
    const researchResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01"
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4000,
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search"
          }
        ],
        messages: [
          {
            role: "user",
            content: `Research "${query}" and generate a sales brief. Determine if this is a PERSON or COMPANY.

If PERSON:
- Full name and current role/title
- Professional experience (recent positions)
- Academic background
- Location
- Notable achievements

If COMPANY:
- Company name and one-line description
- Recent news from 2025 (with links)
- Main competitors
- Products/services
- Key personnel

Use web search to find current information. Format as a clear, concise brief suitable for sales teams. Use markdown formatting for Slack.`
          }
        ]
      })
    });
    
    clearTimeout(timeout);

    if (!researchResponse.ok) {
      console.error('Anthropic API error:', researchResponse.status, await researchResponse.text());
      throw new Error(`Anthropic API failed: ${researchResponse.status}`);
    }

    const researchData = await researchResponse.json();
    console.log('Got research data');
    const briefText = researchData.content
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n");

    const channelId = "C03K9HLRYR3";

    const slackMessage = {
      channel: channelId,
      text: `*Sales Brief: ${query}*\n\n${briefText}`,
      mrkdwn: true
    };

    await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${slackToken}`
      },
      body: JSON.stringify(slackMessage)
    });

    console.log('Brief posted to Slack');

  } catch (error) {
    console.error('Process brief error:', error);
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});