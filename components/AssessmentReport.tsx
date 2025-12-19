
import React, { useState, useEffect } from 'react';
import { AssessmentResult, Rubric } from '../types';
import { CheckCircle2, AlertCircle, BarChart3, RefreshCcw, Printer, Share2, Check, Pencil, FileText, ArrowLeft, MessageSquare, ThumbsUp, ArrowRight, RotateCw, Bot, AlertTriangle } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';


interface AssessmentReportProps {
  result: AssessmentResult;
  rubric: Rubric;
  onReset?: () => void;
  onStartOver?: () => void;
  onReassess?: () => void;
  isBatchMode?: boolean;
  onApprove?: (updatedResult: AssessmentResult) => void;
  isApproved?: boolean;
  aiDetectionThreshold?: number;
}

// Helper component for fields that are inputs on screen but text in print
const EditableField: React.FC<{
  value: string | number;
  onChange: (val: string) => void;
  multiline?: boolean;
  className?: string;
  placeholder?: string;
  type?: string;
  label?: string;
}> = ({ value, onChange, multiline, className = "", placeholder, type = "text", label }) => {
  return (
    <div className="group relative w-full">
      {/* Screen Input */}
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`screen-only w-full rounded border border-transparent hover:border-neutral-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 bg-transparent transition-all outline-none resize-y ${className}`}
          placeholder={placeholder}
          rows={3}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`screen-only w-full rounded border border-transparent hover:border-neutral-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 bg-transparent transition-all outline-none ${className}`}
          placeholder={placeholder}
        />
      )}
      {/* Print Output */}
      <div className={`print-only whitespace-pre-wrap ${className}`}>
        {value || (label ? <span className="text-neutral-300 italic">{label}</span> : '')}
      </div>
    </div>
  );
};

export const AssessmentReport: React.FC<AssessmentReportProps> = ({ 
  result, 
  rubric, 
  onReset, 
  onStartOver, 
  onReassess, 
  isBatchMode = false, 
  onApprove, 
  isApproved = false,
  aiDetectionThreshold = 50
}) => {
  const [data, setData] = useState<AssessmentResult>(result);
  const [isCopied, setIsCopied] = useState(false);
  
  // Update local state if the prop result changes (e.g., switching students in batch view)
  useEffect(() => {
    setData(result);
  }, [result]);
  
  // Recalculate total score whenever individual criteria scores change
  useEffect(() => {
    const newTotal = data.criteriaResults.reduce((acc, c) => acc + (Number(c.score) || 0), 0);
    if (newTotal !== data.totalScore) {
      setData(prev => ({ ...prev, totalScore: newTotal }));
    }
  }, [data.criteriaResults]);

  const percentage = Math.round((data.totalScore / data.maxTotalScore) * 100);
  const isAiFlagged = data.aiGenerationProbability !== undefined && data.aiGenerationProbability >= aiDetectionThreshold;
  
  // Colors for theme
  const chartData = [
    { name: 'Score', value: data.totalScore, color: '#d97706' }, // Amber-600
    { name: 'Lost', value: Math.max(0, data.maxTotalScore - data.totalScore), color: '#e5e5e5' }, // Neutral-200
  ];

  const handlePrint = () => {
    window.print();
  };

  const handleShare = () => {
    try {
      const jsonStr = JSON.stringify(data);
      const base64 = btoa(unescape(encodeURIComponent(jsonStr)));
      const url = `${window.location.origin}${window.location.pathname}?data=${base64}`;
      
      navigator.clipboard.writeText(url).then(() => {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      });
    } catch (e) {
      console.error("Failed to generate share link", e);
      alert("Report is too large to share via link.");
    }
  };

  const handleExportWord = async () => {
    const doc = new Document({
        sections: [{
            children: [
                new Paragraph({ text: "Assessment Report", heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
                new Paragraph({ text: `Rubric: ${rubric.title}`, alignment: AlignmentType.CENTER }),
                new Paragraph({ text: `Date: ${new Date().toLocaleDateString()}`, alignment: AlignmentType.CENTER }),
                new Paragraph({ text: " " }), // Spacer
                
                // Student Info
                new Paragraph({ children: [new TextRun({ text: "Student Name: ", bold: true }), new TextRun(data.studentName || "N/A")] }),
                new Paragraph({ children: [new TextRun({ text: "Index Number: ", bold: true }), new TextRun(data.studentIndexNumber || "N/A")] }),
                new Paragraph({ text: " " }),
                
                // Score
                new Paragraph({ 
                    heading: HeadingLevel.HEADING_1,
                    children: [new TextRun({ text: `Total Score: ${data.totalScore} / ${data.maxTotalScore} (${percentage}%)`})] 
                }),
                new Paragraph({ text: " " }),

                // AI Detection Report (Word Doc)
                ...(data.aiGenerationProbability !== undefined ? [
                    new Paragraph({ text: "AI Content Analysis", heading: HeadingLevel.HEADING_2 }),
                    new Paragraph({ children: [
                        new TextRun({ text: "Estimated Probability of AI Generation: ", bold: true }), 
                        new TextRun({ text: `${data.aiGenerationProbability}%`, color: data.aiGenerationProbability >= aiDetectionThreshold ? "FF0000" : "000000" })
                    ] }),
                    ...(data.aiGenerationProbability >= aiDetectionThreshold ? [
                        new Paragraph({ children: [new TextRun({ text: "⚠️ FLAGGED AS POTENTIAL AI CONTENT", bold: true, color: "FF0000" })] }),
                    ] : []),
                    new Paragraph({ children: [new TextRun({ text: "Analysis: ", bold: true }), new TextRun(data.aiGenerationReasoning || "No analysis provided.")] }),
                    new Paragraph({ text: " " }),
                ] : []),

                // Summary
                new Paragraph({ text: "Executive Summary", heading: HeadingLevel.HEADING_2 }),
                new Paragraph(data.summary),
                new Paragraph({ text: " " }),
                
                // Strengths and Weaknesses
                new Paragraph({ text: "Strengths", heading: HeadingLevel.HEADING_2 }),
                ...data.strengths.map(s => new Paragraph({ text: s, bullet: { level: 0 } })),
                new Paragraph({ text: " " }),
                new Paragraph({ text: "Areas for Improvement", heading: HeadingLevel.HEADING_2 }),
                ...data.weaknesses.map(w => new Paragraph({ text: w, bullet: { level: 0 } })),
                new Paragraph({ text: " " }),

                // Detailed Breakdown
                new Paragraph({ text: "Detailed Criterion Breakdown", heading: HeadingLevel.HEADING_1 }),
                ...data.criteriaResults.flatMap(criterion => {
                    const rubricCriterion = rubric.criteria.find(c => c.name === criterion.criterionName);
                    const maxScore = rubricCriterion ? rubricCriterion.maxScore : 10;
                    return [
                        new Paragraph({ text: `${criterion.criterionName} (${criterion.score} / ${maxScore})`, heading: HeadingLevel.HEADING_2 }),
                        new Paragraph({ children: [new TextRun({ text: "Evidence & Reasoning: ", bold: true, italics: true }), new TextRun({ text: criterion.reasoning, italics: true })] }),
                        new Paragraph({ children: [new TextRun({ text: "Quick Suggestions: ", bold: true }), new TextRun(criterion.suggestions)] }),
                        new Paragraph({ children: [new TextRun({ text: "Detailed Feedback & Coaching: ", bold: true }), new TextRun(criterion.detailedFeedback)] }),
                        new Paragraph({ text: " " }), // Spacer
                    ];
                }),
                
                // Signature
                new Paragraph({ text: " " }),
                new Paragraph({ text: " " }),
                new Paragraph({ text: "___________________________", alignment: AlignmentType.LEFT }),
                new Paragraph({ text: "Lecturer Signature", alignment: AlignmentType.LEFT }),
                 new Paragraph({ text: " " }),
                new Paragraph({ text: " " }),
                new Paragraph({ text: "___________________________", alignment: AlignmentType.LEFT }),
                new Paragraph({ text: "Student Signature", alignment: AlignmentType.LEFT }),
            ],
        }],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Assessment_Report_${data.studentName?.replace(/\s/g, '_') || 'Student'}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleApprove = () => {
      if (onApprove) {
          onApprove(data);
      }
  };


  const updateCriterion = (idx: number, field: keyof typeof data.criteriaResults[0], value: any) => {
    const newCriteria = [...data.criteriaResults];
    newCriteria[idx] = { ...newCriteria[idx], [field]: value };
    setData({ ...data, criteriaResults: newCriteria });
  };

  const updateList = (field: 'strengths' | 'weaknesses', text: string) => {
    // We treat the textarea as a newline-separated list for editing simplicity
    const list = text.split('\n').filter(s => s.trim().length > 0);
    setData({ ...data, [field]: list });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 print:space-y-4 pb-16 font-sans">
      
      {/* Actions Toolbar */}
      <div className="flex justify-between items-center no-print bg-white p-4 rounded-xl border border-neutral-200 shadow-sm flex-wrap gap-2">
        <div className="flex items-center gap-2 text-neutral-800 font-medium">
          {isBatchMode ? (
              isApproved ? (
                  <span className="flex items-center gap-2 text-green-700 font-bold bg-green-50 px-4 py-1.5 rounded-full border border-green-200">
                      <CheckCircle2 size={16} /> Approved
                  </span>
              ) : (
                  <span className="flex items-center gap-2 text-amber-600 font-bold bg-amber-50 px-4 py-1.5 rounded-full border border-amber-200">
                      <Pencil size={16} /> Review Pending
                  </span>
              )
          ) : (
              <>
                  <Pencil size={18} className="text-amber-600" />
                  <span>Edit mode active. Click text to change.</span>
              </>
          )}
        </div>
        <div className="flex gap-3">
          {onReassess && (
            <button
              onClick={onReassess}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 text-neutral-700 hover:text-amber-600 hover:border-amber-300 rounded-lg transition-colors font-medium text-sm shadow-sm"
              title="Force a full re-grade of this assignment by the AI"
            >
              <RotateCw size={16} />
              Reassess
            </button>
          )}
          
          <button
            onClick={handleExportWord}
            // In batch mode, only allow export if approved. In single mode, always allow.
            disabled={isBatchMode && !isApproved}
            className={`flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-lg transition-colors font-medium text-sm shadow-sm
                ${isBatchMode && !isApproved ? 'opacity-50 cursor-not-allowed text-neutral-400' : 'text-neutral-700 hover:bg-neutral-50 hover:border-amber-300 hover:text-amber-700'}
            `}
            title={isBatchMode && !isApproved ? "Approve this report to enable export" : ""}
          >
            <FileText size={16} />
            Export Word
          </button>
          
          <button
            onClick={handlePrint}
            disabled={isBatchMode && !isApproved}
             className={`flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-lg transition-colors font-medium text-sm shadow-sm
                ${isBatchMode && !isApproved ? 'opacity-50 cursor-not-allowed text-neutral-400' : 'text-neutral-700 hover:bg-neutral-50 hover:border-amber-300 hover:text-amber-700'}
            `}
          >
            <Printer size={16} />
            Print / PDF
          </button>

          {!isBatchMode && (
            <button
                onClick={handleShare}
                className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-amber-500 rounded-lg hover:bg-black transition-colors font-bold text-sm shadow-sm min-w-[120px] justify-center"
            >
                {isCopied ? <Check size={16} /> : <Share2 size={16} />}
                {isCopied ? 'Link Copied' : 'Share Link'}
            </button>
          )}

          {isBatchMode && !isApproved && (
              <button
                onClick={handleApprove}
                className="flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-bold text-sm shadow-sm shadow-green-200 animate-pulse"
              >
                  <ThumbsUp size={16} />
                  Approve & Finalize
              </button>
          )}
        </div>
      </div>

      {/* Report Header for PDF */}
      <div className="hidden print-only text-center mb-8 border-b-2 border-neutral-800 pb-4">
        <h1 className="text-2xl font-bold uppercase tracking-wider text-neutral-900 font-serif">Assessment Report</h1>
        <p className="text-neutral-500">{new Date().toLocaleDateString()}</p>
      </div>

      {/* Header Summary Card */}
      <div className="bg-white rounded-xl shadow-sm border border-neutral-200 p-8 flex flex-col items-stretch gap-6 print:border-none print:shadow-none print:p-0">
        
        {/* Student Details */}
        <div className="flex flex-col md:flex-row justify-between gap-6 border-b border-neutral-100 pb-6 print:border-neutral-300">
           <div className="flex-1 space-y-3">
             <div className="flex items-baseline gap-4">
               <span className="text-sm font-bold text-neutral-400 uppercase w-24 flex-shrink-0 tracking-wider">Student</span>
               <EditableField 
                 value={data.studentName || ''} 
                 onChange={(v) => setData({...data, studentName: v})} 
                 className="text-3xl font-bold text-neutral-900 font-serif" 
                 placeholder="Student Name"
               />
             </div>
             <div className="flex items-baseline gap-4">
               <span className="text-sm font-bold text-neutral-400 uppercase w-24 flex-shrink-0 tracking-wider">Index No.</span>
               <EditableField 
                 value={data.studentIndexNumber || ''} 
                 onChange={(v) => setData({...data, studentIndexNumber: v})} 
                 className="text-lg font-medium text-neutral-600 font-mono" 
                 placeholder="Enter Index Number..."
                 label="Index Number"
               />
             </div>
           </div>
           
           {/* Score Visual (Screen Only) */}
           <div className="flex flex-col items-center justify-center min-w-[200px] screen-only">
             <div className="relative w-36 h-36">
                <ResponsiveContainer width="100%" height="100%">
                   <PieChart>
                     <Pie
                       data={chartData}
                       cx="50%"
                       cy="50%"
                       innerRadius={55}
                       outerRadius={70}
                       startAngle={90}
                       endAngle={-270}
                       dataKey="value"
                       stroke="none"
                     >
                       {chartData.map((entry, index) => (
                         <Cell key={`cell-${index}`} fill={entry.color} />
                       ))}
                     </Pie>
                   </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                   <span className="text-4xl font-serif font-bold text-neutral-900">{percentage}%</span>
                </div>
             </div>
             <div className="mt-2 text-neutral-500 font-medium">
                <span className="text-amber-600 font-bold text-lg">{data.totalScore}</span> <span className="text-sm">/ {data.maxTotalScore} points</span>
             </div>
           </div>

           {/* Score Text (Print Only) */}
           <div className="hidden print-only text-right">
              <div className="text-4xl font-bold text-neutral-900">{data.totalScore} <span className="text-xl text-neutral-500 font-normal">/ {data.maxTotalScore}</span></div>
              <div className="text-lg font-medium text-neutral-600">Total Score ({percentage}%)</div>
           </div>
        </div>

        {/* Executive Summary */}
        <div>
          <h3 className="text-sm font-bold text-neutral-400 uppercase mb-3 tracking-wider">Executive Summary</h3>
          <EditableField 
            multiline 
            value={data.summary} 
            onChange={(v) => setData({...data, summary: v})}
            className="text-neutral-700 leading-relaxed text-lg w-full min-h-[5rem] font-serif italic"
          />
        </div>

        {/* AI Detection Section */}
        {data.aiGenerationProbability !== undefined && (
          <div className="mt-2 pt-6 border-t border-neutral-100">
              
              {isAiFlagged && (
                  <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-4 rounded-r animate-pulse print:border-red-500 print:bg-white print:border">
                      <div className="flex items-center gap-2 text-red-700 font-bold">
                          <AlertTriangle size={20} />
                          <span>High Probability of AI Content Detected</span>
                      </div>
                      <p className="text-sm text-red-600 mt-1">
                          This submission has a {data.aiGenerationProbability}% probability of being AI-generated, which exceeds your sensitivity threshold of {aiDetectionThreshold}%.
                      </p>
                  </div>
              )}

              <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                      <Bot size={18} className={isAiFlagged ? "text-red-500" : (data.aiGenerationProbability < 30 ? "text-green-600" : "text-amber-500")} />
                      <span className="text-sm font-bold text-neutral-500 uppercase tracking-wider">AI Content Analysis</span>
                  </div>
                  <span className={`text-lg font-bold ${isAiFlagged ? "text-red-600" : (data.aiGenerationProbability < 30 ? "text-green-600" : "text-amber-600")}`}>
                      {data.aiGenerationProbability}% Probability
                  </span>
              </div>
              
              <div className="w-full bg-neutral-100 rounded-full h-3 mb-2 overflow-hidden border border-neutral-200">
                  <div 
                    className={`h-full transition-all duration-1000 ease-out ${
                        data.aiGenerationProbability < 30 ? "bg-green-500" :
                        data.aiGenerationProbability < aiDetectionThreshold ? "bg-amber-500" : "bg-red-500"
                    }`}
                    style={{ width: `${data.aiGenerationProbability}%` }}
                  ></div>
              </div>

              {/* Legend / Explanation */}
              <div className="grid grid-cols-3 gap-2 text-xs text-neutral-500 mb-4 text-center">
                  <div className={`p-1.5 rounded border ${data.aiGenerationProbability < 30 ? 'bg-green-50 border-green-200 font-bold text-green-700' : 'bg-neutral-50 border-neutral-100 opacity-60'}`}>
                      <div className="mb-0.5">Low (0-29%)</div>
                      <div className="text-[10px] leading-tight">Consistent with human writing patterns.</div>
                  </div>
                  <div className={`p-1.5 rounded border ${data.aiGenerationProbability >= 30 && data.aiGenerationProbability < aiDetectionThreshold ? 'bg-amber-50 border-amber-200 font-bold text-amber-700' : 'bg-neutral-50 border-neutral-100 opacity-60'}`}>
                      <div className="mb-0.5">Medium (30-{aiDetectionThreshold - 1}%)</div>
                      <div className="text-[10px] leading-tight">Mixed signals; may contain some edited AI content.</div>
                  </div>
                  <div className={`p-1.5 rounded border ${data.aiGenerationProbability >= aiDetectionThreshold ? 'bg-red-50 border-red-200 font-bold text-red-700' : 'bg-neutral-50 border-neutral-100 opacity-60'}`}>
                      <div className="mb-0.5">High ({aiDetectionThreshold}-100%)</div>
                      <div className="text-[10px] leading-tight">Strong indicators of generative AI patterns.</div>
                  </div>
              </div>

              <div className={`bg-neutral-50 p-3 rounded-lg border ${isAiFlagged ? 'border-red-200 bg-red-50/20' : 'border-neutral-200'}`}>
                <p className="text-xs font-bold text-neutral-400 uppercase mb-1">Stylistic Analysis</p>
                <EditableField 
                    multiline
                    value={data.aiGenerationReasoning || ''} 
                    onChange={(v) => setData({...data, aiGenerationReasoning: v})}
                    className="text-sm text-neutral-600 leading-relaxed italic"
                    placeholder="AI Detection reasoning..."
                />
              </div>
          </div>
        )}

      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:grid-cols-2 print:gap-8">
        {/* Strengths */}
        <div className="bg-white rounded-xl shadow-sm border border-neutral-200 p-8 print:border print:border-neutral-300 print:shadow-none print:break-inside-avoid">
          <h3 className="flex items-center gap-2 text-lg font-bold text-neutral-900 mb-4 font-serif border-b border-neutral-100 pb-2">
            <CheckCircle2 className="text-green-600 print:text-black" size={20} />
            Strengths
          </h3>
          <EditableField 
            multiline
            value={data.strengths.join('\n')}
            onChange={(v) => updateList('strengths', v)}
            className="text-neutral-600 text-sm whitespace-pre-wrap leading-relaxed min-h-[120px]"
            placeholder="List strengths, one per line..."
          />
        </div>

        {/* Weaknesses */}
        <div className="bg-white rounded-xl shadow-sm border border-neutral-200 p-8 print:border print:border-neutral-300 print:shadow-none print:break-inside-avoid">
          <h3 className="flex items-center gap-2 text-lg font-bold text-neutral-900 mb-4 font-serif border-b border-neutral-100 pb-2">
            <AlertCircle className="text-amber-600 print:text-black" size={20} />
            Areas for Improvement
          </h3>
          <EditableField 
            multiline
            value={data.weaknesses.join('\n')}
            onChange={(v) => updateList('weaknesses', v)}
            className="text-neutral-600 text-sm whitespace-pre-wrap leading-relaxed min-h-[120px]"
            placeholder="List weaknesses, one per line..."
          />
        </div>
      </div>

      {/* Detailed Breakdown */}
      <div className="bg-white rounded-xl shadow-sm border border-neutral-200 overflow-hidden print:shadow-none print:border print:border-neutral-300 mt-8">
        <div className="bg-neutral-900 px-8 py-4 border-b border-neutral-200 print:bg-neutral-100 print:border-neutral-300">
           <h3 className="text-lg font-bold text-amber-500 flex items-center gap-2 font-serif">
             <BarChart3 className="text-amber-500 print:text-black" />
             Detailed Criterion Breakdown
           </h3>
        </div>
        <div className="divide-y divide-neutral-100 print:divide-neutral-300">
          {data.criteriaResults.map((criterion, idx) => {
            // Find max score for this criterion from rubric
            const rubricCriterion = rubric.criteria.find(c => c.name === criterion.criterionName);
            const maxScore = rubricCriterion ? rubricCriterion.maxScore : 10; // Fallback

            return (
            <div key={idx} className="p-8 hover:bg-neutral-50 transition-colors print:break-inside-avoid">
              <div className="flex justify-between items-start mb-5">
                <h4 className="font-bold text-neutral-900 text-xl w-2/3 font-serif">{criterion.criterionName}</h4>
                <div className="flex items-center gap-3">
                  <span className="text-neutral-500 text-sm font-bold uppercase tracking-wider print:text-black">Score</span>
                  <div className="flex items-baseline">
                      <EditableField
                        value={criterion.score}
                        onChange={(v) => updateCriterion(idx, 'score', parseFloat(v))}
                        type="number"
                        className="w-16 text-center font-bold text-2xl text-amber-600 bg-transparent border-b-2 border-amber-100 focus:border-amber-500 rounded-none px-1 print:border-none print:bg-white print:text-black"
                      />
                      <span className="text-neutral-400 text-lg font-medium">/ {maxScore}</span>
                  </div>
                </div>
              </div>
              <div className="space-y-6">
                {/* Reasoning Block */}
                <div className="bg-neutral-50 p-4 rounded-lg border border-neutral-100 print:bg-white print:border-none print:p-0">
                   <p className="text-xs font-bold text-neutral-400 uppercase mb-2 tracking-wide">Evidence & Reasoning (Quoted & Traceable)</p>
                   <EditableField 
                     multiline
                     value={criterion.reasoning}
                     onChange={(v) => updateCriterion(idx, 'reasoning', v)}
                     className="text-neutral-700 text-sm italic w-full"
                   />
                </div>
                
                {/* Suggestions Block */}
                <div>
                   <p className="text-xs font-bold text-neutral-400 uppercase mb-2 tracking-wide">Quick Suggestions</p>
                   <EditableField
                     multiline
                     value={criterion.suggestions}
                     onChange={(v) => updateCriterion(idx, 'suggestions', v)}
                     className="text-neutral-600 text-sm w-full"
                   />
                </div>

                {/* Detailed Feedback Block - New */}
                <div>
                   <div className="flex items-center gap-2 mb-2">
                      <MessageSquare size={14} className="text-amber-500" />
                      <p className="text-xs font-bold text-amber-600 uppercase tracking-wide">Detailed Feedback & Coaching</p>
                   </div>
                   <EditableField
                     multiline
                     value={criterion.detailedFeedback || ''}
                     onChange={(v) => updateCriterion(idx, 'detailedFeedback', v)}
                     className="text-neutral-700 text-sm w-full leading-relaxed pl-2 border-l-2 border-amber-200"
                     placeholder="Detailed feedback tailored to the student..."
                   />
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </div>
      
      {/* Signature Section - Visible on Screen and Print */}
      <div className="mt-12 bg-white p-10 rounded-xl border border-neutral-200 print:border-none print:mt-16 print:break-inside-avoid">
        <div className="grid grid-cols-2 gap-16">
          <div className="space-y-12">
            <div className="border-b border-neutral-900 h-8 w-3/4"></div>
            <div>
              <p className="font-bold text-neutral-900 font-serif">Lecturer Signature</p>
              <p className="text-sm text-neutral-500 mt-1">Date: __________________</p>
            </div>
          </div>
          <div className="space-y-12">
            <div className="border-b border-neutral-900 h-8 w-3/4"></div>
            <div>
              <p className="font-bold text-neutral-900 font-serif">Student Signature</p>
              <p className="text-sm text-neutral-500 mt-1">Date: __________________</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-center pt-8 no-print gap-4">
        <button
          onClick={onStartOver}
          className="flex items-center gap-2 text-neutral-500 hover:text-neutral-900 transition-colors font-bold px-4 py-2 hover:bg-neutral-100 rounded-lg"
        >
          <ArrowLeft size={18} />
          {isBatchMode ? 'Back to Dashboard' : 'Back to Rubric'}
        </button>
        
        {!isBatchMode && onReset && (
            <button
            onClick={onReset}
            className="flex items-center gap-2 bg-neutral-900 text-amber-500 px-6 py-2 rounded-lg hover:bg-black transition-colors font-bold shadow-lg shadow-neutral-500/10"
            >
            <RefreshCcw size={18} />
            Grade Another Assignment
            </button>
        )}
      </div>

    </div>
  );
};
