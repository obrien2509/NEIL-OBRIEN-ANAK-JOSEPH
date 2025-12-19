
import React, { useState, useRef } from 'react';
import { AssignmentData, CalibrationExample, AssignmentFile, Rubric } from '../types';
import { Upload, Plus, Check, Trash2, FileText, Target, Info, Bot, Settings2, Image as ImageIcon, Film, Music, Globe, File as FileIcon, X, Sparkles, MessageCircle } from 'lucide-react';
import mammoth from 'mammoth';
import { verifyCalibrationExample } from '../services/geminiService';

interface CalibrationUploadProps {
  onComplete: (examples: CalibrationExample[], threshold: number) => void;
  existingExamples: CalibrationExample[];
  initialThreshold?: number;
  rubric: Rubric;
}

export const CalibrationUpload: React.FC<CalibrationUploadProps> = ({ onComplete, existingExamples, initialThreshold = 50, rubric }) => {
  const [examples, setExamples] = useState<CalibrationExample[]>(existingExamples);
  const [currentText, setCurrentText] = useState('');
  const [currentFiles, setCurrentFiles] = useState<AssignmentFile[]>([]);
  const [currentScore, setCurrentScore] = useState<number | ''>('');
  const [currentNotes, setCurrentNotes] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [aiThreshold, setAiThreshold] = useState(initialThreshold);
  
  // Verification State
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{ understanding: string; consistencyCheck: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setIsProcessing(true);
      const newFiles: File[] = Array.from(e.target.files);
      const processedFiles: AssignmentFile[] = [];

      for (const file of newFiles) {
        try {
          if (file.name.endsWith('.docx')) {
             const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (ev) => resolve(ev.target?.result as ArrayBuffer);
                reader.onerror = reject;
                reader.readAsArrayBuffer(file);
             });
             const result = await mammoth.extractRawText({ arrayBuffer });
             if (result.value) {
                 setCurrentText(prev => prev + (prev ? '\n\n' : '') + `--- Content from ${file.name} ---\n` + result.value);
             }
          } else {
             const base64Data = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = (ev) => resolve(ev.target?.result as string);
                reader.readAsDataURL(file);
             });
             processedFiles.push({
               name: file.name,
               mimeType: file.type,
               data: base64Data
             });
          }
        } catch (error) {
          console.error("Error reading file", error);
          alert(`Could not process ${file.name}`);
        }
      }
      
      setCurrentFiles(prev => [...prev, ...processedFiles]);
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeFile = (index: number) => {
    setCurrentFiles(currentFiles.filter((_, i) => i !== index));
  };

  const handleVerify = async () => {
    if ((!currentText && currentFiles.length === 0) || currentScore === '' || !currentNotes) {
      alert("Please provide the assignment content, score, and your notes first.");
      return;
    }
    
    setIsVerifying(true);
    setVerificationResult(null);

    try {
        const assignment: AssignmentData = { text: currentText, files: currentFiles };
        const result = await verifyCalibrationExample(rubric, assignment, Number(currentScore), currentNotes);
        setVerificationResult(result);
    } catch (e) {
        console.error(e);
        alert("Verification failed. Please check your internet connection.");
    } finally {
        setIsVerifying(false);
    }
  };

  const addExample = () => {
    if ((!currentText && currentFiles.length === 0) || currentScore === '' || !currentNotes) {
      alert("Please provide the assignment content (text or files), the score you gave it, and your feedback notes.");
      return;
    }

    const newExample: CalibrationExample = {
      id: crypto.randomUUID(),
      assignmentData: { text: currentText, files: currentFiles },
      scoreGiven: Number(currentScore),
      markerNotes: currentNotes
    };

    setExamples([...examples, newExample]);
    
    // Reset form
    setCurrentText('');
    setCurrentFiles([]);
    setCurrentScore('');
    setCurrentNotes('');
    setVerificationResult(null);
  };

  const removeExample = (id: string) => {
    setExamples(examples.filter(e => e.id !== id));
  };

  const getFileIcon = (mimeType: string) => {
      if (mimeType.startsWith('image/')) return <ImageIcon size={16} className="text-purple-500" />;
      if (mimeType.startsWith('video/')) return <Film size={16} className="text-red-500" />;
      if (mimeType.startsWith('audio/')) return <Music size={16} className="text-blue-500" />;
      if (mimeType.includes('html')) return <Globe size={16} className="text-orange-500" />;
      return <FileIcon size={16} className="text-neutral-400" />;
  };

  const MIN_EXAMPLES = 3;
  const remaining = Math.max(0, MIN_EXAMPLES - examples.length);

  return (
    <div className="max-w-6xl mx-auto p-8 bg-white rounded-xl shadow-sm border border-neutral-200">
      <div className="mb-8">
        <h2 className="text-3xl font-serif font-bold text-neutral-900 flex items-center gap-3">
          <div className="p-2 bg-neutral-900 rounded-lg">
             <Target className="w-6 h-6 text-amber-500" />
          </div>
          System Calibration
        </h2>
        <p className="text-neutral-500 mt-2 text-lg">
          Teach the AI your grading style. Upload past examples, verify the AI understands your logic, and ensure consistency.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Form - Changed background to white */}
        <div className="space-y-5 bg-white p-6 rounded-xl border border-neutral-200 shadow-sm relative">
          <h3 className="font-bold text-neutral-800 text-lg">Add "Ground Truth" Example</h3>
          
          <div>
            <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wide mb-2">Student Work (Text & Files)</label>
            <div className="relative">
              <textarea 
                value={currentText}
                onChange={(e) => setCurrentText(e.target.value)}
                className="w-full p-4 rounded-lg border border-neutral-300 bg-white focus:ring-2 focus:ring-amber-500 outline-none h-40 text-sm resize-none"
                placeholder="Paste student text here..."
              />
               <button 
                  onClick={() => !isProcessing && fileInputRef.current?.click()}
                  className="absolute bottom-3 right-3 p-2 bg-white rounded-full shadow border border-neutral-200 hover:text-amber-600 transition-colors z-10"
                  title="Upload Files (Docx, PDF, Video, Audio, Images)"
               >
                  {isProcessing ? <div className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"/> : <Upload size={16} />}
               </button>
               <input 
                 type="file" 
                 ref={fileInputRef} 
                 onChange={handleFileChange} 
                 className="hidden" 
                 multiple 
                 accept="image/*,application/pdf,.docx,video/*,audio/*,.html,.htm,.txt" 
                />
            </div>
            
            {/* File Previews */}
            {currentFiles.length > 0 && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {currentFiles.map((file, idx) => (
                        <div key={idx} className="flex items-center gap-2 p-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs relative group">
                            {getFileIcon(file.mimeType)}
                            <span className="truncate flex-1 font-medium">{file.name}</span>
                            <button 
                                onClick={() => removeFile(idx)}
                                className="text-neutral-400 hover:text-red-500 transition-colors"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div>
                <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wide mb-2">Total Score Given</label>
                <input 
                  type="number"
                  value={currentScore}
                  onChange={(e) => setCurrentScore(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full p-2.5 rounded-lg border border-neutral-300 bg-white focus:ring-2 focus:ring-amber-500 outline-none font-bold"
                  placeholder="e.g. 75"
                />
             </div>
          </div>

          <div>
             <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wide mb-2">Your Feedback / Rationale</label>
             <textarea 
                value={currentNotes}
                onChange={(e) => setCurrentNotes(e.target.value)}
                className="w-full p-4 rounded-lg border border-neutral-300 bg-white focus:ring-2 focus:ring-amber-500 outline-none h-24 text-sm resize-none"
                placeholder="Briefly explain why you gave this score. E.g., 'Good thesis but weak evidence in paragraph 2.'"
             />
          </div>

          {/* Verification / Negotiation Section */}
          <div className="pt-2">
            {!verificationResult ? (
                <button 
                    onClick={handleVerify}
                    disabled={(!currentText && currentFiles.length === 0) || currentScore === '' || !currentNotes || isVerifying}
                    className="w-full py-3 bg-neutral-100 text-neutral-900 font-bold rounded-lg hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 border border-neutral-300"
                >
                    {isVerifying ? (
                        <>
                         <div className="w-4 h-4 border-2 border-neutral-500 border-t-transparent rounded-full animate-spin"/>
                         Analyzing your logic...
                        </>
                    ) : (
                        <>
                         <Sparkles size={18} className="text-amber-500" />
                         Analyze & Verify Logic
                        </>
                    )}
                </button>
            ) : (
                <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="flex items-start gap-3 mb-3">
                        <MessageCircle className="text-amber-600 mt-1 flex-shrink-0" size={20} />
                        <div>
                            <h4 className="font-bold text-amber-800 text-sm uppercase tracking-wide mb-1">AI Understanding</h4>
                            <p className="text-sm text-neutral-700 leading-relaxed mb-2">"{verificationResult.understanding}"</p>
                            <p className="text-xs text-neutral-500 italic border-t border-amber-100 pt-2">{verificationResult.consistencyCheck}</p>
                        </div>
                    </div>
                    
                    <div className="flex gap-2">
                        <button 
                            onClick={() => setVerificationResult(null)}
                            className="flex-1 py-2 bg-white text-neutral-600 font-bold rounded-lg border border-neutral-200 hover:bg-neutral-50 text-xs"
                        >
                            Refine Notes
                        </button>
                        <button 
                            onClick={addExample}
                            className="flex-1 py-2 bg-neutral-900 text-white font-bold rounded-lg hover:bg-black text-xs flex items-center justify-center gap-1"
                        >
                            <Plus size={14} />
                            Confirm & Add
                        </button>
                    </div>
                </div>
            )}
          </div>
          
        </div>

        {/* List */}
        <div className="flex flex-col h-full">
           <div className="flex-1 overflow-y-auto space-y-3 max-h-[500px] pr-2 mb-6">
             <h3 className="font-bold text-neutral-800 text-lg mb-4 flex justify-between items-center sticky top-0 bg-white z-10 py-2">
               Your Examples
               <span className={`text-sm px-2 py-1 rounded ${remaining === 0 ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                 {examples.length} / {MIN_EXAMPLES} Ready
               </span>
             </h3>

             {examples.length === 0 ? (
               <div className="h-40 border-2 border-dashed border-neutral-200 rounded-lg flex flex-col items-center justify-center text-neutral-400 p-6 text-center">
                  <Info size={24} className="mb-2" />
                  <p>No examples added yet.</p>
                  <p className="text-xs mt-1">Upload work to teach the AI your grading standards.</p>
               </div>
             ) : (
               examples.map((ex, idx) => (
                 <div key={ex.id} className="p-4 bg-white border border-neutral-200 rounded-lg shadow-sm hover:border-amber-300 transition-colors relative group">
                    <div className="flex justify-between items-start mb-2">
                       <div className="font-bold text-neutral-800">Example {idx + 1}</div>
                       <div className="font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded text-sm">Score: {ex.scoreGiven}</div>
                    </div>
                    {ex.assignmentData.text ? (
                        <p className="text-xs text-neutral-500 line-clamp-2 italic mb-2">"{ex.assignmentData.text.substring(0, 100)}..."</p>
                    ) : (
                        <p className="text-xs text-neutral-500 italic mb-2">[Multimedia Submission]</p>
                    )}
                    
                    {ex.assignmentData.files.length > 0 && (
                        <div className="flex gap-2 mb-2">
                             {ex.assignmentData.files.slice(0, 3).map((f, i) => (
                                 <span key={i} className="text-[10px] bg-neutral-100 px-1.5 py-0.5 rounded text-neutral-600 border border-neutral-200 flex items-center gap-1">
                                     {getFileIcon(f.mimeType)} {f.name.substring(0, 10)}...
                                 </span>
                             ))}
                             {ex.assignmentData.files.length > 3 && <span className="text-[10px] text-neutral-400">+{ex.assignmentData.files.length - 3}</span>}
                        </div>
                    )}

                    <p className="text-sm text-neutral-700 border-t border-neutral-100 pt-2"><span className="font-bold text-xs text-neutral-400 uppercase">Marker Notes:</span> {ex.markerNotes}</p>
                    
                    <button 
                      onClick={() => removeExample(ex.id)}
                      className="absolute top-2 right-2 p-1.5 text-neutral-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 size={16} />
                    </button>
                 </div>
               ))
             )}
           </div>
           
           {/* Settings - Changed background to white */}
            <div className="bg-white rounded-xl p-5 border border-neutral-200 shadow-sm mb-6">
                <div className="flex items-center gap-2 mb-3 text-neutral-800">
                    <Settings2 size={18} className="text-amber-600" />
                    <h4 className="font-bold text-sm uppercase tracking-wide">Detection Settings</h4>
                </div>
                <div className="space-y-4">
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
                                <Bot size={16} className="text-neutral-400" />
                                AI Detection Threshold
                            </label>
                            <span className={`text-sm font-bold px-2 py-0.5 rounded ${aiThreshold > 70 ? 'bg-red-100 text-red-700' : 'bg-neutral-100 text-neutral-700'}`}>
                                {aiThreshold}%
                            </span>
                        </div>
                        <input 
                            type="range" 
                            min="0" 
                            max="100" 
                            value={aiThreshold}
                            onChange={(e) => setAiThreshold(Number(e.target.value))}
                            className="w-full h-2 bg-neutral-100 rounded-lg appearance-none cursor-pointer accent-amber-500 hover:accent-amber-600"
                        />
                        <p className="text-xs text-neutral-400 mt-2">
                            Scores above this probability will be flagged with a prominent warning in the assessment report.
                        </p>
                    </div>
                </div>
            </div>

           <div className="pt-2 border-t border-neutral-100">
             <button
               onClick={() => onComplete(examples, aiThreshold)}
               disabled={remaining > 0}
               className="w-full py-4 bg-amber-500 text-white font-bold rounded-xl shadow-lg shadow-amber-500/20 hover:bg-amber-600 disabled:bg-neutral-200 disabled:text-neutral-400 disabled:shadow-none disabled:cursor-not-allowed transition-all text-lg flex items-center justify-center gap-2"
             >
                {remaining > 0 ? `Add ${remaining} More Examples to Continue` : 'Complete Calibration & Start Grading'}
                {remaining === 0 && <Check size={20} />}
             </button>
           </div>
        </div>
      </div>
    </div>
  );
};
