
import React, { useState, useRef } from 'react';
import { AssignmentData, AssignmentFile } from '../types';
import { Upload, X, FileText, Type, Sparkles, File as FileIcon, Trash2, Layers, Video, Mic, Globe, Image as ImageIcon, Music, Film, User, Hash } from 'lucide-react';
import mammoth from 'mammoth';

interface AssignmentInputProps {
  onGrade: (data: AssignmentData) => void;
  onBatchGrade: (batchData: AssignmentData[]) => void;
  isGrading: boolean;
}

export const AssignmentInput: React.FC<AssignmentInputProps> = ({ onGrade, onBatchGrade, isGrading }) => {
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentIndexNumber, setStudentIndexNumber] = useState('');
  const [files, setFiles] = useState<AssignmentFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setIsProcessing(true);
      const newFiles: File[] = Array.from(e.target.files);
      
      const processedFiles: AssignmentFile[] = [];

      for (const file of newFiles) {
        try {
          if (file.name.endsWith('.docx')) {
             // Handle Word Document
             const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (ev) => resolve(ev.target?.result as ArrayBuffer);
                reader.onerror = reject;
                reader.readAsArrayBuffer(file);
             });
             
             const result = await mammoth.extractRawText({ arrayBuffer });
             
             processedFiles.push({
                 name: file.name,
                 mimeType: 'text/plain',
                 data: result.value
             });

          } else {
             // Handle PDF, Image, Audio, Video, HTML - Read as Base64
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
          console.error(`Error processing file ${file.name}:`, error);
          alert(`Failed to process ${file.name}`);
        }
      }
      
      if (isBatchMode) {
          setFiles(prev => [...prev, ...processedFiles]);
      } else {
          // In single mode, extract docx text to main area, keep others as attachments
          const docxFiles = processedFiles.filter(f => f.mimeType === 'text/plain');
          const otherFiles = processedFiles.filter(f => f.mimeType !== 'text/plain');

          if (docxFiles.length > 0) {
              const extractedText = docxFiles.map(f => `\n\n--- Content from ${f.name} ---\n${f.data}`).join('');
              setText(prev => prev + extractedText);
          }
          setFiles(prev => [...prev, ...otherFiles]);
      }

      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleClear = () => {
    if (window.confirm("Are you sure you want to remove all text, URLs, and files?")) {
        setText('');
        setUrl('');
        setStudentName('');
        setStudentIndexNumber('');
        setFiles([]);
    }
  };

  const handleSubmit = () => {
    if (isBatchMode) {
        if (files.length === 0) return;
        const batchPayload: AssignmentData[] = files.map(f => {
            if (f.mimeType === 'text/plain') {
                return { 
                  text: f.data, 
                  files: [],
                  submissionTitle: f.name // Preserve filename for dashboard
                }; 
            } else {
                return { 
                  text: '', 
                  files: [f],
                  submissionTitle: f.name // Preserve filename for dashboard
                };
            }
        });
        onBatchGrade(batchPayload);
    } else {
        if (!text && !url && files.length === 0) return;
        onGrade({ 
          text, 
          url, 
          files,
          submissionTitle: url || (files.length > 0 ? files[0].name : 'Text Submission'),
          studentName,
          studentIndexNumber
        });
    }
  };

  const getFileIcon = (mimeType: string) => {
      if (mimeType.startsWith('image/')) return <ImageIcon size={48} className="text-purple-500" />;
      if (mimeType.startsWith('video/')) return <Film size={48} className="text-red-500" />;
      if (mimeType.startsWith('audio/')) return <Music size={48} className="text-blue-500" />;
      if (mimeType.includes('html')) return <Globe size={48} className="text-orange-500" />;
      return <FileIcon size={48} className="text-neutral-400" />;
  };

  return (
    <div className="max-w-5xl mx-auto p-8 bg-white rounded-xl shadow-sm border border-neutral-200">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-6">
        <div>
            <h2 className="text-3xl font-serif font-bold text-neutral-900 mb-2">
                {isBatchMode ? 'Batch Upload' : 'Upload Student Work'}
            </h2>
            <p className="text-neutral-500">
                {isBatchMode 
                    ? 'Upload multiple files (Docs, Videos, Audio, Images). Each file is treated as a separate student.' 
                    : 'Provide text, URLs, or multimedia files (Video, Audio, Poster) for a single student assignment.'}
            </p>
        </div>
        
        <div className="flex items-center gap-3">
             {/* Mode Toggle */}
             <div className="bg-neutral-100 p-1.5 rounded-xl flex text-sm font-bold">
                <button
                    onClick={() => { setIsBatchMode(false); setFiles([]); setText(''); setUrl(''); setStudentName(''); setStudentIndexNumber(''); }}
                    className={`px-4 py-2 rounded-lg transition-all flex items-center gap-2 ${!isBatchMode ? 'bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200' : 'text-neutral-500 hover:text-neutral-700'}`}
                >
                    <FileText size={18} />
                    Single
                </button>
                <button
                    onClick={() => { setIsBatchMode(true); setFiles([]); setText(''); setUrl(''); setStudentName(''); setStudentIndexNumber(''); }}
                    className={`px-4 py-2 rounded-lg transition-all flex items-center gap-2 ${isBatchMode ? 'bg-white text-neutral-900 shadow-sm ring-1 ring-neutral-200' : 'text-neutral-500 hover:text-neutral-700'}`}
                >
                    <Layers size={18} />
                    Batch
                </button>
             </div>

            {(text || url || files.length > 0) && (
                <button
                    onClick={handleClear}
                    className="flex items-center gap-2 px-4 py-2.5 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors text-sm font-bold"
                >
                    <Trash2 size={18} />
                </button>
            )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 mb-8">
        
        {/* Student Details & URL (Single Mode Only) */}
        {!isBatchMode && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
             {/* Student Name */}
             <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                <div className="flex items-center gap-2 mb-2 text-neutral-800 font-bold">
                     <div className="p-1.5 bg-white rounded border border-neutral-200">
                         <User size={16} className="text-amber-500" />
                     </div>
                     <span>Student Name (Optional)</span>
                </div>
                <input 
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full p-3 rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 outline-none text-sm"
                />
             </div>

             {/* Index Number */}
             <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                <div className="flex items-center gap-2 mb-2 text-neutral-800 font-bold">
                     <div className="p-1.5 bg-white rounded border border-neutral-200">
                         <Hash size={16} className="text-amber-500" />
                     </div>
                     <span>Index Number (Optional)</span>
                </div>
                <input 
                    type="text"
                    value={studentIndexNumber}
                    onChange={(e) => setStudentIndexNumber(e.target.value)}
                    placeholder="e.g. A1234567"
                    className="w-full p-3 rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 outline-none text-sm"
                />
             </div>

             {/* URL */}
             <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                 <div className="flex items-center gap-2 mb-2 text-neutral-800 font-bold">
                     <div className="p-1.5 bg-white rounded border border-neutral-200">
                         <Globe size={16} className="text-blue-500" />
                     </div>
                     <span>URL / Portfolio Link</span>
                 </div>
                 <input 
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/project"
                    className="w-full p-3 rounded-lg border border-neutral-300 focus:ring-2 focus:ring-amber-500 outline-none text-sm"
                 />
             </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Text Input Section - Only available in Single Mode */}
            {!isBatchMode && (
            <div className="flex flex-col h-full">
            <div className="flex items-center gap-2 mb-3 text-neutral-800 font-bold">
                <div className="p-1.5 bg-neutral-100 rounded">
                    <Type size={18} />
                </div>
                <span>Essay / Text</span>
            </div>
            <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="flex-1 w-full p-5 rounded-xl border border-neutral-300 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none resize-none min-h-[300px] text-neutral-700 bg-neutral-50 text-base font-mono leading-relaxed"
                placeholder="Paste text here, or upload a Word doc to automatically extract text..."
            />
            </div>
            )}

            {/* File Upload Section */}
            <div className={`flex flex-col h-full ${isBatchMode ? 'col-span-2' : ''}`}>
            <div className="flex items-center justify-between mb-3 text-neutral-800 font-bold">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-neutral-100 rounded">
                        <Upload size={18} />
                    </div>
                    <span>{isBatchMode ? 'Upload Files' : 'Multimedia & Files'}</span>
                </div>
                {isBatchMode && files.length > 0 && (
                    <span className="text-xs bg-amber-100 text-amber-800 px-3 py-1 rounded-full font-bold border border-amber-200">
                        {files.length} Assignments Queued
                    </span>
                )}
            </div>
            
            <div 
                className="flex-1 border-2 border-dashed border-neutral-300 rounded-xl bg-neutral-50 p-6 flex flex-col items-center justify-center min-h-[300px] hover:border-amber-400 hover:bg-neutral-50/80 transition-all cursor-pointer relative group"
                onClick={() => !isProcessing && fileInputRef.current?.click()}
            >
                {files.length === 0 ? (
                <div className="text-center text-neutral-400 group-hover:text-amber-500 transition-colors">
                    <div className="flex justify-center gap-4 mb-4">
                        <Video className="w-8 h-8 opacity-50" />
                        <Mic className="w-8 h-8 opacity-50" />
                        <ImageIcon className="w-8 h-8 opacity-50" />
                        <Globe className="w-8 h-8 opacity-50" />
                    </div>
                    <p className="font-bold text-lg text-neutral-600 group-hover:text-amber-600">Click to upload submissions</p>
                    <p className="text-sm mt-1">Supports: Video (mp4), Audio (mp3), Images (png/jpg), PDF, Docx, HTML</p>
                </div>
                ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 w-full h-full content-start overflow-y-auto max-h-[400px] p-2">
                    {files.map((file, idx) => (
                    <div key={idx} className="relative group aspect-[3/4] rounded-lg overflow-hidden border border-neutral-200 bg-white flex flex-col items-center justify-center p-4 text-center hover:shadow-lg transition-all hover:border-amber-300">
                        {file.mimeType.startsWith('image/') ? (
                        <div className="w-full h-24 mb-3 relative shadow-inner">
                            <img src={file.data} alt={file.name} className="w-full h-full object-cover rounded" />
                        </div>
                        ) : (
                        <div className="mb-3 text-neutral-400 group-hover:text-amber-500 transition-colors">
                            {getFileIcon(file.mimeType)}
                        </div>
                        )}
                        
                        <span className="text-xs font-bold text-neutral-800 line-clamp-2 w-full break-words leading-tight">{file.name}</span>
                        <span className="text-[10px] uppercase font-bold text-neutral-400 mt-2 bg-neutral-100 px-2 py-0.5 rounded">
                            {file.mimeType.split('/')[1] || 'FILE'}
                        </span>
                        
                        <button
                        onClick={(e) => { e.stopPropagation(); removeFile(idx); }}
                        className="absolute top-2 right-2 bg-neutral-900 text-white p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-md z-10 hover:bg-red-600"
                        >
                        <X size={14} />
                        </button>
                        
                        {isBatchMode && (
                            <div className="absolute top-2 left-2 bg-amber-500 text-white text-[10px] font-bold px-2 py-1 rounded shadow-sm">
                                #{idx + 1}
                            </div>
                        )}
                    </div>
                    ))}
                    <div className="flex items-center justify-center aspect-[3/4] rounded-lg border-2 border-dashed border-neutral-300 text-neutral-300 hover:text-amber-500 hover:border-amber-400 hover:bg-white transition-all">
                    <div className="flex flex-col items-center">
                            <Upload size={28} className="mb-2" />
                            <span className="text-xs font-bold uppercase">Add More</span>
                    </div>
                    </div>
                </div>
                )}
                
                {isProcessing && (
                <div className="absolute inset-0 bg-white/90 flex items-center justify-center z-20 backdrop-blur-sm rounded-xl">
                    <div className="flex flex-col items-center">
                    <div className="w-10 h-10 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin mb-3"></div>
                    <span className="text-base font-bold text-neutral-800">Processing media...</span>
                    </div>
                </div>
                )}

                <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
                multiple
                accept="image/*,application/pdf,.docx,video/*,audio/*,.html,.htm"
                />
            </div>
            </div>
        </div>

      </div>

      <div className="flex justify-end pt-6 border-t border-neutral-100">
        <button
          onClick={handleSubmit}
          disabled={isGrading || isProcessing || (!text && !url && files.length === 0)}
          className={`
            flex items-center gap-2 px-10 py-4 rounded-xl font-bold text-lg shadow-xl transition-all
            ${isGrading || isProcessing || (!text && !url && files.length === 0) 
              ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed' 
              : 'bg-neutral-900 text-amber-500 hover:bg-black hover:scale-[1.02]'}
          `}
        >
          {isGrading ? (
            <>
              <div className="w-5 h-5 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin" />
              {isBatchMode ? `Grading Batch (${files.length})...` : 'Grading Assignment...'}
            </>
          ) : (
            <>
              {isBatchMode ? <Layers size={22} /> : <Sparkles size={22} />}
              {isBatchMode ? `Start Batch Grading (${files.length})` : 'Grade Assignment'}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
