
import React, { useState, useEffect } from 'react';
import { Rubric, AppStep, AssignmentData, AssessmentResult, BatchItem, CalibrationExample } from './types';
import { RubricEditor } from './components/RubricEditor';
import { AssignmentInput } from './components/AssignmentInput';
import { AssessmentReport } from './components/AssessmentReport';
import { CalibrationUpload } from './components/CalibrationUpload';
import { gradeAssignment } from './services/geminiService';
import { GraduationCap, ChevronRight, Check, FileText, Loader2, AlertCircle, CheckCircle2, Circle, LayoutDashboard, Target } from 'lucide-react';

const DEFAULT_RUBRIC: Rubric = {
  id: 'default-1',
  title: 'Persuasive Essay',
  taskDescription: 'Write a persuasive essay arguing for or against a specific policy change in your school. The essay should be 500-700 words.',
  criteria: [
    {
      id: 'c1',
      name: 'Argument & Thesis',
      description: 'Clear, strong thesis statement and logical progression of arguments.',
      maxScore: 20
    },
    {
      id: 'c2',
      name: 'Evidence & Analysis',
      description: 'Uses relevant evidence to support claims; deep analysis of evidence.',
      maxScore: 20
    },
    {
      id: 'c3',
      name: 'Structure & Flow',
      description: 'Logical paragraph structure, smooth transitions, and clear organization.',
      maxScore: 10
    }
  ]
};

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>(AppStep.SETUP_RUBRIC);
  const [rubric, setRubric] = useState<Rubric>(DEFAULT_RUBRIC);
  const [isGrading, setIsGrading] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<AssessmentResult | null>(null);
  
  // Store the current single-mode assignment for re-assessment
  const [currentAssignment, setCurrentAssignment] = useState<AssignmentData | null>(null);

  // Calibration State
  const [calibrationExamples, setCalibrationExamples] = useState<CalibrationExample[]>([]);
  // AI Detection Settings
  const [aiDetectionThreshold, setAiDetectionThreshold] = useState<number>(50);

  const [error, setError] = useState<string | null>(null);

  // Batch State
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);

  // Check for shared report in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const data = params.get('data');
    if (data) {
      try {
        const jsonStr = decodeURIComponent(escape(window.atob(data)));
        const decoded = JSON.parse(jsonStr);
        // Basic validation
        if (decoded.totalScore !== undefined && decoded.criteriaResults) {
          setAssessmentResult(decoded);
          setStep(AppStep.VIEW_REPORT);
          // Clean URL without reloading to avoid sharing confusion
          window.history.replaceState({}, '', window.location.pathname);
        }
      } catch (e) {
        console.error("Failed to parse shared data", e);
        setError("Invalid or expired shared link.");
      }
    }
  }, []);

  const handleSaveRubric = (newRubric: Rubric) => {
    setRubric(newRubric);
    setStep(AppStep.CALIBRATION);
  };

  const handleCalibrationComplete = (examples: CalibrationExample[], threshold: number) => {
      setCalibrationExamples(examples);
      setAiDetectionThreshold(threshold);
      setStep(AppStep.INPUT_ASSIGNMENT);
  };

  const handleGrade = async (data: AssignmentData) => {
    setIsGrading(true);
    setError(null);
    setCurrentAssignment(data); // Store for potential re-assessment
    try {
      const result = await gradeAssignment(rubric, data, calibrationExamples);
      setAssessmentResult(result);
      setStep(AppStep.VIEW_REPORT);
    } catch (err: any) {
      setError(err.message || 'Failed to grade assignment. Please try again.');
    } finally {
      setIsGrading(false);
    }
  };

  const handleReassessSingle = async () => {
    if (!currentAssignment) return;
    setIsGrading(true); 
    setError(null);
    try {
       const result = await gradeAssignment(rubric, currentAssignment, calibrationExamples);
       setAssessmentResult(result);
    } catch (err: any) {
        setError("Reassessment failed: " + err.message);
    } finally {
        setIsGrading(false);
    }
  };

  // Process Batch Queue
  const handleBatchGrade = async (batchDataList: AssignmentData[]) => {
      // 1. Initialize Batch Items with Improved Naming
      const items: BatchItem[] = batchDataList.map(data => {
          let name = data.submissionTitle || "Untitled Assignment";
          
          if (!data.submissionTitle) {
              if (data.files.length > 0) {
                  name = data.files[0].name;
              } else if (data.url) {
                  name = data.url;
              } else if (data.text) {
                  // Create snippet from text
                  const snippet = data.text.trim().split(/\s+/).slice(0, 5).join(' ');
                  name = `Text: "${snippet}..."`;
              }
          }

          return {
              id: crypto.randomUUID(),
              fileName: name,
              fileData: data,
              status: 'pending'
          };
      });
      
      setBatchItems(items);
      setStep(AppStep.BATCH_REVIEW);
      setSelectedBatchId(items[0].id); // Select first one pending
      
      // 2. Start Processing Queue (Sequential to respect API limits)
      processBatchQueue(items);
  };

  const processBatchQueue = async (initialItems: BatchItem[]) => {
      // Create a working copy of IDs to process
      const ids = initialItems.map(i => i.id);
      
      for (const id of ids) {
          // Set to processing
          setBatchItems(prev => prev.map(item => item.id === id ? { ...item, status: 'processing' } : item));
          
          try {
              const item = initialItems.find(i => i.id === id);
              if (!item) continue;

              const result = await gradeAssignment(rubric, item.fileData, calibrationExamples);
              
              setBatchItems(prev => prev.map(i => i.id === id ? { 
                  ...i, 
                  status: 'review_needed', 
                  result: result 
              } : i));

          } catch (err: any) {
              setBatchItems(prev => prev.map(i => i.id === id ? { 
                  ...i, 
                  status: 'error', 
                  errorMessage: err.message 
              } : i));
          }
      }
  };

  const handleBatchReassess = async (itemId: string) => {
      setBatchItems(prev => prev.map(i => i.id === itemId ? { ...i, status: 'processing' } : i));
      
      const item = batchItems.find(i => i.id === itemId);
      if (!item) return;

      try {
          const result = await gradeAssignment(rubric, item.fileData, calibrationExamples);
          setBatchItems(prev => prev.map(i => i.id === itemId ? {
              ...i,
              status: 'review_needed',
              result: result
          } : i));
      } catch (err: any) {
          setBatchItems(prev => prev.map(i => i.id === itemId ? {
              ...i,
              status: 'error',
              errorMessage: "Reassess failed: " + err.message
          } : i));
      }
  };

  const handleApproveBatchItem = (id: string, updatedResult: AssessmentResult) => {
      setBatchItems(prev => prev.map(item => 
          item.id === id ? { ...item, status: 'approved', result: updatedResult } : item
      ));

      // Auto-advance to next non-approved item
      const currentIndex = batchItems.findIndex(i => i.id === id);
      const nextItem = batchItems.find((item, idx) => idx > currentIndex && item.status !== 'approved');
      if (nextItem) {
          setSelectedBatchId(nextItem.id);
      }
  };


  const handleReset = () => {
    setAssessmentResult(null);
    setCurrentAssignment(null);
    setStep(AppStep.INPUT_ASSIGNMENT);
    setError(null);
    setBatchItems([]);
  };

  const steps = [
    { id: AppStep.SETUP_RUBRIC, label: 'Rubric' },
    { id: AppStep.CALIBRATION, label: 'Calibrate' },
    { id: AppStep.INPUT_ASSIGNMENT, label: 'Upload' },
    { id: AppStep.VIEW_REPORT, label: 'Results' },
    { id: AppStep.BATCH_REVIEW, label: 'Batch Dashboard' }
  ];

  // Helper for Batch Dashboard sidebar
  const getStatusIcon = (status: BatchItem['status']) => {
      switch(status) {
          case 'processing': return <Loader2 size={16} className="animate-spin text-amber-500" />;
          case 'approved': return <CheckCircle2 size={16} className="text-green-500" />;
          case 'error': return <AlertCircle size={16} className="text-red-500" />;
          case 'review_needed': return <Circle size={16} className="text-amber-500 fill-amber-100" />;
          default: return <Circle size={16} className="text-neutral-300" />;
      }
  };

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900 pb-12 font-sans">
      {/* Navbar */}
      <nav className="bg-neutral-900 border-b border-neutral-800 sticky top-0 z-50 no-print shadow-md">
        <div className="max-w-7xl mx-auto px-6 h-18 flex items-center justify-between py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-amber-600 rounded-lg flex items-center justify-center text-neutral-900 shadow-lg shadow-amber-900/20">
              <GraduationCap size={24} />
            </div>
            <h1 className="text-2xl font-bold text-white font-serif tracking-tight">
              Rubric<span className="text-amber-500">AI</span>
            </h1>
          </div>
          
          <div className="hidden md:flex items-center space-x-1">
             {steps.filter(s => s.id !== AppStep.BATCH_REVIEW || batchItems.length > 0).map((s, idx, arr) => {
               const isActive = step === s.id;
               
               return (
               <React.Fragment key={s.id}>
                 <button 
                    onClick={() => setStep(s.id)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full transition-all duration-300 ${
                      isActive 
                      ? 'bg-neutral-800 text-amber-500 font-bold shadow-inner ring-1 ring-neutral-700' 
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                   }`}>
                   <span className={`w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold border ${isActive ? 'border-amber-500 text-amber-500' : 'border-neutral-600 text-neutral-500'}`}>
                        {idx + 1}
                   </span>
                   <span className="text-sm font-medium tracking-wide">{s.label}</span>
                 </button>
                 {idx < arr.length - 1 && <div className="w-8 h-[1px] bg-neutral-800"></div>}
               </React.Fragment>
             )})}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 pt-10">
        
        {error && (
          <div className="mb-8 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 shadow-sm rounded-r-lg flex items-center gap-3">
            <AlertCircle className="text-red-500" />
            <div>
                <span className="font-bold block">System Error</span>
                <span className="text-sm">{error}</span>
            </div>
          </div>
        )}

        <div className="transition-all duration-300 ease-in-out">
          {step === AppStep.SETUP_RUBRIC && (
            <RubricEditor initialRubric={rubric} onSave={handleSaveRubric} />
          )}

          {step === AppStep.CALIBRATION && (
            <CalibrationUpload 
                existingExamples={calibrationExamples}
                onComplete={handleCalibrationComplete}
                initialThreshold={aiDetectionThreshold}
                rubric={rubric}
            />
          )}

          {step === AppStep.INPUT_ASSIGNMENT && (
            <div>
               <div className="mb-8 flex items-center justify-between max-w-5xl mx-auto bg-white p-5 rounded-xl shadow-sm border border-neutral-200">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center text-amber-600 border border-amber-100">
                      <Target size={24} />
                    </div>
                    <div>
                      <p className="text-xs text-neutral-400 uppercase font-bold tracking-wider mb-1">Grading Standard & Calibration</p>
                      <h3 className="font-bold text-neutral-900 text-lg font-serif">
                          {rubric.title} 
                          {calibrationExamples.length > 0 && <span className="text-sm font-sans font-normal text-green-600 ml-2 bg-green-50 px-2 py-0.5 rounded">({calibrationExamples.length} Examples Tuned)</span>}
                      </h3>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                        onClick={() => setStep(AppStep.CALIBRATION)} 
                        className="text-sm font-bold text-neutral-600 hover:text-amber-600 px-4 py-2 hover:bg-neutral-50 rounded-lg transition-colors border border-transparent hover:border-neutral-200"
                    >
                        Adjust Calibration
                    </button>
                    <button 
                        onClick={() => setStep(AppStep.SETUP_RUBRIC)} 
                        className="text-sm font-bold text-neutral-900 hover:text-amber-600 px-5 py-2 hover:bg-neutral-50 rounded-lg transition-colors border border-neutral-200"
                    >
                        Edit Rubric
                    </button>
                  </div>
               </div>
               <AssignmentInput onGrade={handleGrade} onBatchGrade={handleBatchGrade} isGrading={isGrading} />
            </div>
          )}

          {step === AppStep.VIEW_REPORT && (
            assessmentResult ? (
              <div className="relative">
                  {isGrading && (
                      <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center backdrop-blur-sm rounded-xl">
                          <div className="flex flex-col items-center">
                              <Loader2 size={48} className="animate-spin text-amber-500 mb-4" />
                              <p className="font-bold text-lg">Reassessing Assignment...</p>
                          </div>
                      </div>
                  )}
                  <AssessmentReport 
                    result={assessmentResult} 
                    rubric={rubric} 
                    onReset={handleReset} 
                    onStartOver={() => setStep(AppStep.SETUP_RUBRIC)}
                    onReassess={currentAssignment ? handleReassessSingle : undefined}
                    aiDetectionThreshold={aiDetectionThreshold}
                  />
              </div>
            ) : (
                <div className="max-w-2xl mx-auto text-center py-20 bg-white rounded-2xl shadow-sm border border-neutral-200">
                    <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-6 text-neutral-400">
                        <FileText size={32} />
                    </div>
                    <h2 className="text-3xl font-serif font-bold text-neutral-900 mb-3">No Report Generated</h2>
                    <p className="text-neutral-500 mb-8 max-w-md mx-auto">Upload and grade a student assignment to generate a detailed assessment report.</p>
                    <button 
                        onClick={() => setStep(AppStep.INPUT_ASSIGNMENT)}
                        className="px-8 py-3 bg-neutral-900 text-amber-500 font-bold rounded-lg hover:bg-black transition-all shadow-lg shadow-neutral-500/20"
                    >
                        Go to Upload
                    </button>
                </div>
            )
          )}

          {/* BATCH DASHBOARD VIEW */}
          {step === AppStep.BATCH_REVIEW && (
             batchItems.length > 0 ? (
             <div className="flex flex-col lg:flex-row gap-8 h-[calc(100vh-140px)] min-h-[600px]">
                 {/* Sidebar List */}
                 <div className="w-full lg:w-1/4 bg-white rounded-xl shadow-sm border border-neutral-200 overflow-hidden flex flex-col">
                     <div className="p-5 border-b border-neutral-100 bg-neutral-50/50">
                         <div className="flex items-center gap-2 mb-2">
                             <LayoutDashboard size={18} className="text-amber-600"/>
                             <h3 className="font-bold text-neutral-900 font-serif">Batch Queue</h3>
                         </div>
                         <div className="flex justify-between items-center text-xs font-medium text-neutral-500 mt-2">
                            <span className="bg-neutral-200 px-2 py-0.5 rounded text-neutral-700">{batchItems.length} Total</span>
                            <span className="text-green-600">{batchItems.filter(i => i.status === 'approved').length} Approved</span>
                         </div>
                     </div>
                     <div className="overflow-y-auto flex-1 p-3 space-y-2 bg-neutral-50/30">
                         {batchItems.map(item => (
                             <button
                                key={item.id}
                                onClick={() => setSelectedBatchId(item.id)}
                                className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-all border ${
                                    selectedBatchId === item.id 
                                    ? 'bg-white border-amber-400 shadow-md shadow-amber-900/5 ring-1 ring-amber-400/20' 
                                    : 'bg-white border-transparent hover:border-neutral-200 hover:shadow-sm text-neutral-600'
                                }`}
                             >
                                 <div className="flex-shrink-0">{getStatusIcon(item.status)}</div>
                                 <div className="min-w-0">
                                     <p className={`truncate font-bold text-sm ${selectedBatchId === item.id ? 'text-neutral-900' : 'text-neutral-700'}`}>
                                         {item.result?.studentName || "Processing..."}
                                     </p>
                                     <p className="text-xs text-neutral-400 truncate mt-0.5">{item.fileName}</p>
                                 </div>
                             </button>
                         ))}
                     </div>
                     <div className="p-4 border-t border-neutral-100 bg-white">
                         <button 
                            onClick={handleReset}
                            className="w-full py-2.5 text-sm text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg font-medium transition-colors"
                        >
                             Exit Batch Mode
                         </button>
                     </div>
                 </div>

                 {/* Main Review Area */}
                 <div className="w-full lg:w-3/4 flex flex-col h-full overflow-y-auto pr-2 rounded-xl">
                     {selectedBatchId && batchItems.find(i => i.id === selectedBatchId) ? (
                         (() => {
                             const item = batchItems.find(i => i.id === selectedBatchId)!;
                             if (item.status === 'processing' || item.status === 'pending') {
                                 return (
                                     <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-xl shadow-sm border border-neutral-200 text-neutral-400">
                                         <Loader2 size={48} className="animate-spin mb-6 text-amber-500" />
                                         <p className="text-xl font-serif font-bold text-neutral-800">Analyzing {item.fileName}...</p>
                                         <p className="text-sm mt-2 text-neutral-500">AI is generating detailed feedback.</p>
                                     </div>
                                 );
                             }
                             if (item.status === 'error') {
                                 return (
                                     <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-xl shadow-sm border border-neutral-200 text-neutral-400">
                                         <AlertCircle size={48} className="mb-6 text-red-400" />
                                         <p className="text-xl font-serif font-bold text-neutral-800">Grading Failed</p>
                                         <p className="text-sm text-red-600 mt-2 max-w-md text-center">{item.errorMessage}</p>
                                         <button 
                                            onClick={() => handleBatchReassess(item.id)}
                                            className="mt-6 px-6 py-2 bg-neutral-900 text-amber-500 font-bold rounded-lg hover:bg-black transition-colors"
                                         >
                                             Retry
                                         </button>
                                     </div>
                                 );
                             }
                             if (item.result) {
                                 return (
                                     <AssessmentReport 
                                        key={item.id} // Important: Force remount on switch
                                        result={item.result} 
                                        rubric={rubric}
                                        onStartOver={() => setStep(AppStep.INPUT_ASSIGNMENT)}
                                        onReassess={() => handleBatchReassess(item.id)}
                                        isBatchMode={true}
                                        isApproved={item.status === 'approved'}
                                        onApprove={(updated) => handleApproveBatchItem(item.id, updated)}
                                        aiDetectionThreshold={aiDetectionThreshold}
                                     />
                                 );
                             }
                             return null;
                         })()
                     ) : (
                         <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-xl border border-dashed border-neutral-300 text-neutral-400">
                             <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mb-4">
                                <LayoutDashboard size={24} className="text-neutral-300"/>
                             </div>
                             <p className="font-medium">Select a student from the sidebar to review.</p>
                         </div>
                     )}
                 </div>
             </div>
             ) : (
                 <div className="max-w-2xl mx-auto text-center py-20 bg-white rounded-2xl shadow-sm border border-neutral-200">
                    <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-6 text-neutral-400">
                        <LayoutDashboard size={32} />
                    </div>
                    <h2 className="text-3xl font-serif font-bold text-neutral-900 mb-3">No Active Batch</h2>
                    <p className="text-neutral-500 mb-8 max-w-md mx-auto">Start a batch upload to grade multiple students at once.</p>
                    <button 
                        onClick={() => setStep(AppStep.INPUT_ASSIGNMENT)}
                        className="px-8 py-3 bg-neutral-900 text-amber-500 font-bold rounded-lg hover:bg-black transition-all shadow-lg shadow-neutral-500/20"
                    >
                        Start New Batch
                    </button>
                </div>
             )
          )}

        </div>
      </main>
    </div>
  );
};

export default App;
