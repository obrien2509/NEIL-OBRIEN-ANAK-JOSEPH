
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { Rubric, AssignmentData, AssessmentResult, CalibrationExample } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const assessmentSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    studentName: { type: Type.STRING, description: "Name of the student if found in the text, otherwise 'Student'" },
    studentIndexNumber: { type: Type.STRING, description: "Student ID or Index Number if found in the text/header." },
    summary: { type: Type.STRING, description: "A comprehensive executive summary of the assessment." },
    totalScore: { type: Type.NUMBER, description: "The total calculated score based on the criteria." },
    aiGenerationProbability: { type: Type.NUMBER, description: "Estimated percentage (0-100) likelihood that the text is AI-generated based on stylistic patterns." },
    aiGenerationReasoning: { type: Type.STRING, description: "Explanation of the AI probability score, citing specific stylistic features (e.g. repetition, lack of depth, specific vocabulary) or confirming human-like traits." },
    criteriaResults: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          criterionName: { type: Type.STRING },
          score: { type: Type.NUMBER },
          reasoning: { 
            type: Type.STRING, 
            description: "CRITICAL: You MUST include direct quotes from the student's text or timestamp references (for audio/video) and cite the specific location. Explicitly explain why it met or failed the specific rubric level." 
          },
          suggestions: { type: Type.STRING, description: "Brief bullet points on what to fix." },
          detailedFeedback: { 
            type: Type.STRING, 
            description: "A detailed, constructive feedback paragraph. Reference specific parts of the work and the rubric requirements." 
          },
        },
        required: ["criterionName", "score", "reasoning", "suggestions", "detailedFeedback"],
      },
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of key strengths identified." },
    weaknesses: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of areas for improvement." },
  },
  required: ["summary", "totalScore", "criteriaResults", "strengths", "weaknesses", "aiGenerationProbability", "aiGenerationReasoning"],
};

const rubricParsingSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "Title of the assignment or rubric" },
    taskDescription: { type: Type.STRING, description: "The specific instructions, prompt, or question given to the students for this assignment, if available in the file." },
    criteria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          maxScore: { type: Type.NUMBER },
        },
        required: ["name", "description", "maxScore"],
      },
    },
  },
  required: ["title", "criteria"],
};

const verificationSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    understanding: { type: Type.STRING, description: "A concise statement (2-3 sentences) summarizing what the AI understands about the marker's grading style based on this example." },
    consistencyCheck: { type: Type.STRING, description: "Confirmation of whether the score seems aligned with the rubric, or if it seems stricter/lenient than the rubric implies (which is fine, the AI needs to learn this strictness)." }
  },
  required: ["understanding", "consistencyCheck"]
};

export const parseRubric = async (content: string, mimeType: string): Promise<{ title: string; taskDescription: string; criteria: { name: string; description: string; maxScore: number }[] }> => {
  try {
    const parts: any[] = [];
    
    parts.push({ 
      text: "Analyze the provided content (image, pdf, or text) and extract the grading rubric details. Identify the assignment title, the task instructions/prompt (what the student was asked to do), and a list of scoring criteria. For each criterion, extract the name, detailed description of expectations, and maximum points." 
    });

    if (mimeType.startsWith('image/') || mimeType === 'application/pdf') {
       // content is expected to be a data URL, so we split to get base64
       const base64Clean = content.split(',')[1] || content;
       parts.push({
        inlineData: {
          data: base64Clean,
          mimeType: mimeType,
        }
      });
    } else {
      // Assume text
      parts.push({ text: `RUBRIC CONTENT:\n${content}` });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: rubricParsingSchema,
      },
    });

    if (!response.text) {
      throw new Error("No response generated from AI.");
    }

    const result = JSON.parse(response.text) as any;
    
    // Ensure taskDescription exists
    return {
        title: result.title,
        taskDescription: result.taskDescription || '',
        criteria: result.criteria
    };

  } catch (error) {
    console.error("Rubric parsing failed:", error);
    throw error;
  }
};

export const verifyCalibrationExample = async (
  rubric: Rubric,
  assignment: AssignmentData,
  score: number,
  notes: string
): Promise<{ understanding: string; consistencyCheck: string }> => {
  try {
     const parts: any[] = [];
     const rubricText = `
      RUBRIC TITLE: ${rubric.title}
      CRITERIA:
      ${rubric.criteria.map(c => `- ${c.name} (Max ${c.maxScore} pts): ${c.description}`).join('\n')}
    `;

     parts.push({ text: `
      You are an expert grading assistant being trained by a human instructor. 
      
      CONTEXT:
      The instructor has provided a "Calibration Example" to teach you their specific grading style, strictness, and priorities.
      
      INPUT DATA:
      1. Rubric: Provided below.
      2. Student Submission: Provided below.
      3. Instructor's Score: ${score}
      4. Instructor's Notes: "${notes}"

      TASK:
      Analyze the Instructor's Score and Notes in relation to the Student Submission and Rubric.
      Explain back to the instructor what you have learned about their grading style. 
      For example: "I understand that you punish grammar errors heavily even if the content is good," or "I see that you are generous with creativity points."
      
      ${rubricText}
     `});

    if (assignment.text) {
      parts.push({ text: `STUDENT ASSIGNMENT TEXT:\n${assignment.text.substring(0, 2000)}... (truncated for analysis)` });
    }

    assignment.files.forEach((file) => {
      const base64Clean = file.data.split(',')[1] || file.data;
      parts.push({
        inlineData: {
          data: base64Clean,
          mimeType: file.mimeType,
        }
      });
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: verificationSchema,
      },
    });

    if (!response.text) return { understanding: "Could not analyze.", consistencyCheck: "N/A" };
    return JSON.parse(response.text);

  } catch (error) {
    console.error("Verification failed", error);
    throw error;
  }
};

export const gradeAssignment = async (
  rubric: Rubric, 
  assignment: AssignmentData,
  calibrationExamples: CalibrationExample[] = []
): Promise<AssessmentResult> => {
  try {
    const parts: any[] = [];

    // Format examples for the prompt
    let examplesText = "";
    if (calibrationExamples.length > 0) {
      examplesText = "CALIBRATION EXAMPLES - STRICT ADHERENCE REQUIRED:\n";
      examplesText += "You must use the following examples to calibrate your scoring. If the current assignment is of similar quality to an example, it MUST receive a similar score.\n\n";
      calibrationExamples.forEach((ex, idx) => {
        examplesText += `--- CALIBRATION EXAMPLE ${idx + 1} ---\n`;
        examplesText += `Student Work Snippet: ${ex.assignmentData.text ? ex.assignmentData.text.substring(0, 300) + "..." : "[File Content]"}\n`;
        examplesText += `SCORE GIVEN: ${ex.scoreGiven}\n`;
        examplesText += `MARKER'S REASONING: ${ex.markerNotes}\n`;
        examplesText += `------------------------------\n\n`;
      });
    }

    // Add Rubric Context
    const rubricText = `
      You are an expert academic grader. Your task is to evaluate a student's assignment based on the provided rubric and, MOST IMPORTANTLY, the specific grading style demonstrated in the Calibration Examples.
      
      RUBRIC TITLE: ${rubric.title}

      TASK / ASSIGNMENT INSTRUCTIONS (Context):
      ${rubric.taskDescription ? rubric.taskDescription : "No specific task instructions provided. Judge based on the rubric criteria alone."}
      
      CRITERIA:
      ${rubric.criteria.map(c => `- ${c.name} (Max ${c.maxScore} pts): ${c.description}`).join('\n')}
      
      ${examplesText}

      CITATION & TRACEABILITY RULES (STRICT):
      1. **Cite Evidence**: For every criterion score, you MUST quote specific phrases or sentences from the student's work to justify your decision. 
         - If the submission is Audio/Video, reference timestamps (e.g., "At 0:45, the student argues...").
         - If the submission is a Website/Poster, describe the visual element (e.g., "The header image accurately depicts...").
      2. **Locate Evidence**: Explicitly state where the evidence is found.
      3. **Reference Rubric**: Explicitly link the observed evidence to the specific wording in the rubric.
      4. **Constructive**: Be rigorous but helpful.
      
      AI DETECTION INSTRUCTIONS:
      Analyze the content for stylistic markers typical of AI-generated content vs. human work. 
      Estimate a probability percentage (0% = Definitely Human, 100% = Definitely AI) and explain your reasoning.

      CONSISTENCY CHECK & CALIBRATION:
      - Before finalizing scores, mentally compare this student's work against the CALIBRATION EXAMPLES provided.
      - If the quality is comparable to Example 1 (Score: X), your total score must be very close to X.
      - Adopt the tone and strictness level of the 'Marker's Reasoning' in the examples.
      
      INSTRUCTIONS:
      1. Analyze the provided assignment content (Text, Files, or URL).
      2. Determine the AI Generation Probability.
      3. For each criterion, assign a score.
      4. Provide the "Reasoning" and "DetailedFeedback" adhering strictly to the citation rules above.
      5. Identify the student's name and index number if available.
    `;
    
    parts.push({ text: rubricText });

    // Add Assignment Text
    if (assignment.text) {
      parts.push({ text: `STUDENT ASSIGNMENT TEXT:\n${assignment.text}` });
    }

    // Add URL
    if (assignment.url) {
        parts.push({ text: `STUDENT SUBMISSION URL: ${assignment.url}\n(Please analyze the textual and structural content found at this URL if accessible, or treat it as a reference.)`});
    }

    // Add Assignment Files (Images, PDFs, Audio, Video)
    assignment.files.forEach((file) => {
      // Remove data URL prefix if present for the API call
      const base64Clean = file.data.split(',')[1] || file.data;
      
      parts.push({
        inlineData: {
          data: base64Clean,
          mimeType: file.mimeType,
        }
      });
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash", // 2.5 Flash is multimodal (Audio, Video, Text, Images)
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: assessmentSchema,
        temperature: 0.1, // Lower temperature for higher consistency
      },
    });

    if (!response.text) {
      throw new Error("No response generated from AI.");
    }

    const result = JSON.parse(response.text) as AssessmentResult;
    
    // Calculate max total score for reference
    const maxTotal = rubric.criteria.reduce((acc, c) => acc + c.maxScore, 0);
    
    return {
      ...result,
      studentName: assignment.studentName || result.studentName,
      studentIndexNumber: assignment.studentIndexNumber || result.studentIndexNumber,
      maxTotalScore: maxTotal
    };

  } catch (error) {
    console.error("Grading failed:", error);
    throw error;
  }
};
